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
    v.regex(/^[\w-]{1,39}\/[\w.-]{1,100}$/u, 'A repository looks like owner/name'),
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
  organizationName: string;
}

/** Every rule for a workflow's repository, in all organizations or only in one. */
const findRules = async (db: Database, workflow: Workflow, organization = '') => {
  const { repository, repository_id: id } = workflow;
  // An admin only knows the name. The first workflow that uses it settles which repository that is, so that
  // nobody can take over the name later.
  await db.sql`UPDATE ci_rules SET repository_id = ${id}
    WHERE repository = ${repository} AND repository_id IS NULL`;
  const { rows } = await db.sql<{ rows: StoredRule[] }>`
    SELECT ci_rules.id, ci_rules.organization_id AS organization, organizations.name AS "organizationName",
      ci_rules.repository, ci_rules.branch, ci_rules.role FROM ci_rules
    JOIN organizations ON organizations.id = ci_rules.organization_id
    WHERE ci_rules.repository_id = ${id}
      AND (${organization} = '' OR ci_rules.organization_id = ${organization})`;
  return rows;
};

/** Forgets the keys of jobs that are long over. */
const deleteEndedKeys = async (db: Database) => {
  const now = Date.now();
  await db.sql`DELETE FROM keys
    WHERE id IN (SELECT key_id FROM ci_keys WHERE expires_at < ${now})`;
  await db.sql`DELETE FROM ci_keys WHERE expires_at < ${now}`;
};

export type CiKey =
  /** `organization` is the name of the one whose cache it opens. */
  | { kind: 'key'; key: string; expiresAt: number; organization: string }
  /** No rule covers the workflow. */
  | { kind: 'refused' }
  /** Several organizations have rules for its repository, and it didn't say which. */
  | { kind: 'ambiguous' };

/** Gives a workflow a key for one job, that does the most its rules allow. */
export const createCiKey = async (
  db: Database,
  workflow: Workflow,
  organization: string | undefined,
): Promise<CiKey> => {
  const all = await findRules(db, workflow, organization);
  // Before the branch is considered. Otherwise a job that one organization doesn't cover would quietly use the
  // cache of another, which may have allowed the repository without its people knowing.
  if (new Set(all.map((rule) => rule.organization)).size > 1) {
    return { kind: 'ambiguous' };
  }
  const rules = all.filter(({ branch }) => isOnBranch(workflow, branch));
  if (rules.length === 0) {
    return { kind: 'refused' };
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
  return { kind: 'key', key, expiresAt, organization: best.organizationName };
};
