import type {
  ActivityChange,
  Membership,
  Person,
  Role,
} from '@turborepo-remote-cache/dashboard/contract';

import { DEFAULT_ORGANIZATION } from '@turborepo-remote-cache/dashboard/contract';

import type { Database } from '../utils/stats';

type Member = Omit<Person, 'serverAdmin'>;

/** Adds a change to an organization's activity log. */
export const recordActivity = (
  db: Database,
  { organization, actor, change }: { organization: string; actor: string; change: ActivityChange },
) =>
  db.sql`INSERT INTO activity (id, organization_id, at, actor, change)
    VALUES (${crypto.randomUUID()}, ${organization}, ${Date.now()}, ${actor}, ${JSON.stringify(change)})`;

/** Someone who signs in without an invitation starts as a reader of the first organization. */
export const joinDefaultOrganization = async (
  db: Database,
  { id, name }: { id: string; name: string },
) => {
  await db.sql`INSERT INTO members (organization_id, user_id, role)
    VALUES (${DEFAULT_ORGANIZATION}, ${id}, 'reader') ON CONFLICT (organization_id, user_id) DO NOTHING`;
  await recordActivity(db, {
    organization: DEFAULT_ORGANIZATION,
    actor: name,
    change: { kind: 'person-joined', subject: name, role: 'reader' },
  });
};

export const isBlocked = async (db: Database, email: string) => {
  const { rows } = await db.sql<{ rows: unknown[] }>`
    SELECT 1 AS blocked FROM blocked_users
    JOIN "user" ON "user"."id" = blocked_users.user_id
    WHERE "user"."email" = ${email.toLowerCase()}`;
  return rows.length > 0;
};

export const listMemberships = async (db: Database, user: string) => {
  const { rows } = await db.sql<{ rows: Membership[] }>`
    SELECT organizations.id, organizations.name, members.role FROM members
    JOIN organizations ON organizations.id = members.organization_id
    WHERE members.user_id = ${user} ORDER BY organizations.created_at, organizations.id`;
  return rows;
};

export const listPeople = async (db: Database, organization: string) => {
  const { rows } = await db.sql<{ rows: Member[] }>`
    SELECT "user"."id" AS id, "user"."name" AS name, "user"."email" AS email, members.role AS role FROM members
    JOIN "user" ON "user"."id" = members.user_id
    WHERE members.organization_id = ${organization} ORDER BY "user"."name", "user"."id"`;
  return rows;
};

export const findPerson = async (db: Database, organization: string, id: string) =>
  (await listPeople(db, organization)).find((person) => person.id === id);

/** Finds or creates the person with this email. They get their own name the first time they sign in. */
const ensurePerson = async (db: Database, email: string) => {
  const now = new Date().toISOString();
  await db.sql`INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
    VALUES (${crypto.randomUUID()}, ${email}, ${email}, TRUE, ${now}, ${now}) ON CONFLICT ("email") DO NOTHING`;
  const { rows } = await db.sql<{ rows: { id: string; name: string }[] }>`
    SELECT "id", "name" FROM "user" WHERE "email" = ${email}`;
  const [person] = rows;
  if (!person) {
    throw new Error('The new person was not stored');
  }
  return person;
};

export const setRole = (db: Database, organization: string, user: string, role: Role) =>
  db.sql`INSERT INTO members (organization_id, user_id, role) VALUES (${organization}, ${user}, ${role})
    ON CONFLICT (organization_id, user_id) DO UPDATE SET role = excluded.role`;

export const addPerson = async (
  db: Database,
  { organization, email, role }: { organization: string; email: string; role: Role },
): Promise<Member> => {
  const { id, name } = await ensurePerson(db, email);
  await setRole(db, organization, id, role);
  return { id, name, email, role };
};

export const removePerson = (db: Database, organization: string, user: string) =>
  db.sql`DELETE FROM members WHERE organization_id = ${organization} AND user_id = ${user}`;
