import type {
  ActivityEntry,
  Membership,
  ServerOverview,
} from '@turborepo-remote-cache/dashboard/contract';

import { ActivityChangeSchema } from '@turborepo-remote-cache/dashboard/contract';
import * as v from 'valibot';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';
import type { Accounts } from './accounts';

import { listMemberships, recordActivity } from './people';
import { accountLabel } from './personal-address';
import { readServerAdmins } from './server-admins';

const ACTIVITY_SHOWN = 200;

export const OrganizationName = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(60)),
});

export const createOrganization = async (db: Database, actor: string, name: string) => {
  const id = crypto.randomUUID();
  await db.sql`INSERT INTO organizations (id, name, created_at) VALUES (${id}, ${name}, ${Date.now()})`;
  await recordActivity(db, {
    organization: id,
    actor,
    change: { kind: 'organization-created', subject: name },
  });
  return { id };
};

export const renameOrganization = async (
  db: Database,
  actor: string,
  { id, name: before }: Membership,
  name: string,
) => {
  await db.sql`UPDATE organizations SET name = ${name} WHERE id = ${id}`;
  await recordActivity(db, {
    organization: id,
    actor,
    change: { kind: 'organization-renamed', subject: before, name },
  });
};

/** The newest changes first. */
export const listActivity = async (
  db: Database,
  organization: string,
): Promise<ActivityEntry[]> => {
  const { rows } = await db.sql<{
    rows: { id: string; at: number | string; actor: string; change: string }[];
  }>`SELECT id, at, actor, change FROM activity
    WHERE organization_id = ${organization} ORDER BY at DESC, id LIMIT ${ACTIVITY_SHOWN}`;
  return rows.map(({ id, at, actor, change }) => ({
    id,
    // PostgreSQL returns BIGINT as a string.
    at: Number(at),
    actor,
    change: v.parse(ActivityChangeSchema, JSON.parse(change)),
  }));
};

const describeSignIn = (config: AccountsConfig): ServerOverview['signIn'] =>
  config.kind === 'company'
    ? {
        kind: 'company',
        provider: config.providerName,
        issuer: config.issuer,
        domains: config.allowedDomains ?? null,
        admins: config.adminEmails,
      }
    : { kind: 'personal', github: config.github !== undefined, passkeys: config.passkeys };

export const readServerOverview = async (accounts: Accounts): Promise<ServerOverview> => {
  const { config, db } = accounts;
  const organizations = await db.sql<{
    rows: { id: string; name: string; people: number | string }[];
  }>`SELECT organizations.id, organizations.name, COUNT(members.user_id) AS people FROM organizations
    LEFT JOIN members ON members.organization_id = organizations.id
    GROUP BY organizations.id, organizations.name, organizations.created_at
    ORDER BY organizations.created_at, organizations.id`;
  const people = await db.sql<{
    rows: { id: string; name: string; email: string; blocked_at: number | string | null }[];
  }>`SELECT "user"."id" AS id, "user"."name" AS name, "user"."email" AS email, blocked_users.blocked_at FROM "user"
    LEFT JOIN blocked_users ON blocked_users.user_id = "user"."id" ORDER BY "user"."name", "user"."id"`;
  const memberships = await db.sql<{ rows: { user_id: string; name: string }[] }>`
    SELECT members.user_id, organizations.name FROM members
    JOIN organizations ON organizations.id = members.organization_id
    ORDER BY organizations.created_at, organizations.id`;
  const isServerAdmin = await readServerAdmins(accounts);
  const byPerson = Map.groupBy(memberships.rows, (row) => row.user_id);
  return {
    organizations: organizations.rows.map((row) =>
      Object.assign(row, { people: Number(row.people) }),
    ),
    people: people.rows.map(({ id, name, email, blocked_at }) => ({
      id,
      name,
      account: accountLabel(email),
      organizations: (byPerson.get(id) ?? []).map((organization) => organization.name),
      serverAdmin: isServerAdmin({ id, email }),
      blocked: blocked_at !== null,
    })),
    signIn: describeSignIn(config),
  };
};

/** Blocking ends the person's sessions, and sign-in refuses them until they are unblocked. */
export const setBlocked = async (
  db: Database,
  actor: string,
  { id, name }: { id: string; name: string },
  blocked: boolean,
) => {
  // Also before unblocking, because a block can come from an invitation, which leaves the sessions there.
  await db.sql`DELETE FROM "session" WHERE "userId" = ${id}`;
  if (blocked) {
    await db.sql`INSERT INTO blocked_users (user_id, blocked_at) VALUES (${id}, ${Date.now()})
      ON CONFLICT (user_id) DO NOTHING`;
  } else {
    await db.sql`DELETE FROM blocked_users WHERE user_id = ${id}`;
  }
  for (const organization of await listMemberships(db, id)) {
    await recordActivity(db, {
      organization: organization.id,
      actor,
      change: { kind: blocked ? 'person-blocked' : 'person-unblocked', subject: name },
    });
  }
};
