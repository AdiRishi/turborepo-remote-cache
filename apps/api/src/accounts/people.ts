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

/**
 * Makes someone a reader of the first organization, once. An admin who adds a person by email settles where
 * they belong, so this leaves them alone. It runs at every sign-in, so the next one completes it if it fails.
 */
export const placeNewPerson = async (db: Database, { id, name }: { id: string; name: string }) => {
  const placed = await db.sql<{ rows: unknown[] }>`
    SELECT user_id FROM placed_users WHERE user_id = ${id}`;
  if (placed.rows.length > 0) {
    return;
  }
  await db.sql`INSERT INTO members (organization_id, user_id, role)
    VALUES (${DEFAULT_ORGANIZATION}, ${id}, 'reader') ON CONFLICT (organization_id, user_id) DO NOTHING`;
  const { rows } = await db.sql<{ rows: unknown[] }>`
    INSERT INTO placed_users (user_id) VALUES (${id}) ON CONFLICT (user_id) DO NOTHING RETURNING user_id`;
  // Another sign-in at the same moment may have placed them first, and logged it.
  if (rows.length > 0) {
    await recordActivity(db, {
      organization: DEFAULT_ORGANIZATION,
      actor: name,
      change: { kind: 'person-joined', subject: name, role: 'reader' },
    });
  }
};

export const isBlocked = async (db: Database, id: string) => {
  const { rows } = await db.sql<{ rows: unknown[] }>`
    SELECT user_id FROM blocked_users WHERE user_id = ${id}`;
  return rows.length > 0;
};

export const listMemberships = async (db: Database, user: string) => {
  const { rows } = await db.sql<{ rows: Membership[] }>`
    SELECT organizations.id, organizations.name, members.role FROM members
    JOIN organizations ON organizations.id = members.organization_id
    WHERE members.user_id = ${user} ORDER BY organizations.created_at, organizations.id`;
  return rows;
};

export const listPeople = async (db: Database, organization: string): Promise<Member[]> => {
  const { rows } = await db.sql<{
    rows: (Omit<Member, 'signedIn'> & { account: string | null })[];
  }>`SELECT "user"."id" AS id, "user"."name" AS name, "user"."email" AS email, members.role AS role,
      MIN("account"."id") AS account FROM members
    JOIN "user" ON "user"."id" = members.user_id
    LEFT JOIN "account" ON "account"."userId" = "user"."id"
    WHERE members.organization_id = ${organization}
    GROUP BY "user"."id", "user"."name", "user"."email", members.role
    ORDER BY "user"."name", "user"."id"`;
  return rows.map(({ id, name, email, role, account }) => ({
    id,
    name,
    email,
    role,
    signedIn: account !== null,
  }));
};

export const findPerson = async (db: Database, organization: string, id: string) =>
  (await listPeople(db, organization)).find((person) => person.id === id);

const findByEmail = async (db: Database, email: string) => {
  const { rows } = await db.sql<{ rows: { id: string; name: string }[] }>`
    SELECT "id", "name" FROM "user" WHERE "email" = ${email}`;
  return rows[0];
};

/** Creates someone who hasn't signed in. Their first sign-in finds them by email, and brings their name. */
const createPerson = async (db: Database, email: string) => {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  // Placed first, so that they never join the first organization if the rest of this fails.
  await db.sql`INSERT INTO placed_users (user_id) VALUES (${id})`;
  await db.sql`INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
    VALUES (${id}, ${email}, ${email}, TRUE, ${now}, ${now}) ON CONFLICT ("email") DO NOTHING`;
};

/** Adds someone by email, and returns their name, or `undefined` when they are already in the organization. */
export const addPerson = async (
  db: Database,
  { organization, email, role }: { organization: string; email: string; role: Role },
) => {
  if (!(await findByEmail(db, email))) {
    await createPerson(db, email);
  }
  const person = await findByEmail(db, email);
  if (!person) {
    throw new Error('The new person was not stored');
  }
  const { rows } = await db.sql<{ rows: unknown[] }>`
    INSERT INTO members (organization_id, user_id, role) VALUES (${organization}, ${person.id}, ${role})
    ON CONFLICT (organization_id, user_id) DO NOTHING RETURNING user_id`;
  return rows.length > 0 ? person.name : undefined;
};

/** Changes a role, and returns whether the person is still in the organization. */
export const setRole = async (db: Database, organization: string, user: string, role: Role) => {
  const { rows } = await db.sql<{ rows: unknown[] }>`
    UPDATE members SET role = ${role} WHERE organization_id = ${organization} AND user_id = ${user}
    RETURNING user_id`;
  return rows.length > 0;
};

export const removePerson = (db: Database, organization: string, user: string) =>
  db.sql`DELETE FROM members WHERE organization_id = ${organization} AND user_id = ${user}`;
