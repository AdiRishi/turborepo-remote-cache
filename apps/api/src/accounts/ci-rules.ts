import type { CiRule } from '@turborepo-remote-cache/dashboard/contract';

import { KEY_ROLES } from '@turborepo-remote-cache/dashboard/contract';
import * as v from 'valibot';

import type { Database } from '../utils/stats';
import type { Workflow } from './github-actions';

import { isOnBranch } from './github-actions';
import { createKey, mayHold } from './keys';

/** The longest that a job on GitHub's own machines can run. */
const JOB_LASTS = 6 * 60 * 60 * 1000;

export const NewCiRule = v.object({
  repository: v.pipe(
    v.string(),
    v.trim(),
    v.toLowerCase(),
    v.regex(/^[a-z\d-]{1,39}\/[\w.-]{1,100}$/u, 'A repository looks like owner/name'),
  ),
  branch: v.nullable(v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(250))),
  role: v.picklist(KEY_ROLES),
});

export const listCiRules = async (db: Database, organization: string) => {
  const { rows } = await db.sql<{ rows: CiRule[] }>`
    SELECT id, repository, branch, role FROM ci_rules WHERE organization_id = ${organization}
    ORDER BY repository, branch, id`;
  return rows;
};

export const createCiRule = (
  db: Database,
  organization: string,
  { repository, branch, role }: v.InferOutput<typeof NewCiRule>,
) =>
  db.sql`INSERT INTO ci_rules (id, organization_id, repository, branch, role, created_at)
    VALUES (${crypto.randomUUID()}, ${organization}, ${repository}, ${branch}, ${role}, ${Date.now()})`;

/** Deletes a rule, and with it the keys that workflows got through it. Returns the repository it was for. */
export const deleteCiRule = async (db: Database, organization: string, id: string) => {
  const { rows } = await db.sql<{ rows: { repository: string }[] }>`
    DELETE FROM ci_rules WHERE id = ${id} AND organization_id = ${organization} RETURNING repository`;
  return rows[0]?.repository;
};

interface StoredRule extends CiRule {
  organization: string;
}

/** The rules that cover a workflow, in every organization. */
const findRules = async (db: Database, workflow: Workflow) => {
  const { repository, repository_id: id } = workflow;
  // An admin only knows the name. The first workflow that uses it settles which repository that is, so that
  // nobody can take over the name later.
  await db.sql`UPDATE ci_rules SET repository_id = ${id}
    WHERE repository = ${repository} AND repository_id IS NULL`;
  const { rows } = await db.sql<{ rows: StoredRule[] }>`
    SELECT id, organization_id AS organization, repository, branch, role FROM ci_rules
    WHERE repository_id = ${id}`;
  return rows.filter(({ branch }) => isOnBranch(workflow, branch));
};

/** Forgets the keys of jobs that are long over. */
const deleteEndedKeys = async (db: Database) => {
  const now = Date.now();
  await db.sql`DELETE FROM keys
    WHERE id IN (SELECT key_id FROM ci_keys WHERE expires_at < ${now})`;
  await db.sql`DELETE FROM ci_keys WHERE expires_at < ${now}`;
};

export type CiKey =
  | { kind: 'key'; key: string; expiresAt: number }
  /** No rule covers the workflow. */
  | { kind: 'refused' }
  /** Rules of several organizations do, and it didn't say which. */
  | { kind: 'ambiguous' };

/** Gives a workflow a key for one job, that does the most its rules allow. */
export const createCiKey = async (
  db: Database,
  workflow: Workflow,
  organization: string | undefined,
): Promise<CiKey> => {
  const rules = (await findRules(db, workflow)).filter(
    (rule) => organization === undefined || rule.organization === organization,
  );
  const [first] = rules;
  if (!first) {
    return { kind: 'refused' };
  }
  if (rules.some((rule) => rule.organization !== first.organization)) {
    return { kind: 'ambiguous' };
  }
  const best = rules.reduce((a, b) => (mayHold(a.role, b.role) ? a : b));
  await deleteEndedKeys(db);
  const id = crypto.randomUUID();
  const expiresAt = Date.now() + JOB_LASTS;
  // First, so that the key never works without its rule.
  await db.sql`INSERT INTO ci_keys (key_id, rule_id, expires_at)
    VALUES (${id}, ${best.id}, ${expiresAt})`;
  const key = await createKey(db, {
    id,
    organization: best.organization,
    user: null,
    name: workflow.repository,
    role: best.role,
    expiresAt,
  });
  return { kind: 'key', key, expiresAt };
};
