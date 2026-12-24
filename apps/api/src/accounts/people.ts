import type {
  ActivityChange,
  Membership,
  Person,
  Role,
} from '@turborepo-remote-cache/dashboard/contract';

import { DEFAULT_ORGANIZATION } from '@turborepo-remote-cache/dashboard/contract';

import type { Database } from '../utils/stats';

import { revokeKeysOf } from './keys';
import { passkeyAddress } from './personal-address';

type Member = Omit<Person, 'serverAdmin' | 'account'> & { email: string };

/** Adds a change to an organization's activity log, unless it already has an entry with this `id`. */
export const recordActivity = (
  db: Database,
  {
    id = crypto.randomUUID(),
    organization,
    actor,
    change,
  }: { id?: string; organization: string; actor: string; change: ActivityChange },
) =>
  db.sql`INSERT INTO activity (id, organization_id, at, actor, change)
    VALUES (${id}, ${organization}, ${Date.now()}, ${actor}, ${JSON.stringify(change)})
    ON CONFLICT (id) DO NOTHING`;

/** Records that someone's first organization is settled, so a sign-in never puts them in one again. */
const markPlaced = (db: Database, id: string) =>
  db.sql`INSERT INTO placed_users (user_id) VALUES (${id}) ON CONFLICT (user_id) DO NOTHING`;

/**
 * Makes someone a reader of the first organization, once. An admin who adds or removes them settles where they
 * belong instead. It runs at every sign-in and marks them last, so the next one completes it if it fails.
 */
export const placeNewPerson = async (db: Database, { id, name }: { id: string; name: string }) => {
  const placed = await db.sql<{ rows: unknown[] }>`
    SELECT user_id FROM placed_users WHERE user_id = ${id}`;
  if (placed.rows.length > 0) {
    return;
  }
  // Checked again in the same statement, because an admin may have removed them since.
  await db.sql`INSERT INTO members (organization_id, user_id, role)
    SELECT ${DEFAULT_ORGANIZATION}, id, 'reader' FROM "user"
    WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM placed_users WHERE user_id = ${id})
    ON CONFLICT (organization_id, user_id) DO NOTHING`;
  await recordActivity(db, {
    id: `joined-${id}`,
    organization: DEFAULT_ORGANIZATION,
    actor: name,
    change: { kind: 'person-joined', subject: name, role: 'reader' },
  });
  await markPlaced(db, id);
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
    rows: (Omit<Member, 'signedIn'> & { account: string | null; passkey: string | null })[];
  }>`SELECT "user"."id" AS id, "user"."name" AS name, "user"."email" AS email, members.role AS role,
      MIN("account"."id") AS account, MIN("passkey"."id") AS passkey FROM members
    JOIN "user" ON "user"."id" = members.user_id
    LEFT JOIN "account" ON "account"."userId" = "user"."id"
    LEFT JOIN "passkey" ON "passkey"."userId" = "user"."id"
    WHERE members.organization_id = ${organization}
    GROUP BY "user"."id", "user"."name", "user"."email", members.role
    ORDER BY "user"."name", "user"."id"`;
  return rows.map(({ id, name, email, role, account, passkey }) => ({
    id,
    name,
    email,
    role,
    signedIn: account !== null || passkey !== null,
  }));
};

export const findPerson = async (db: Database, organization: string, id: string) =>
  (await listPeople(db, organization)).find((person) => person.id === id);

const findByEmail = async (db: Database, email: string) => {
  const { rows } = await db.sql<{ rows: { id: string; name: string }[] }>`
    SELECT "id", "name" FROM "user" WHERE "email" = ${email}`;
  return rows[0];
};

const insertPerson = (
  db: Database,
  { id, name, email }: { id: string; name: string; email: string },
) => {
  const now = new Date().toISOString();
  return db.sql`INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
    VALUES (${id}, ${name}, ${email}, TRUE, ${now}, ${now}) ON CONFLICT ("email") DO NOTHING`;
};

/** Creates someone who is about to store their first passkey. */
export const createPasskeyPerson = (db: Database, { id, name }: { id: string; name: string }) =>
  insertPerson(db, { id, name, email: passkeyAddress(id) });

/** Makes someone a member of an organization, and leaves the role they have if they already are one. */
export const addMember = (
  db: Database,
  { organization, user, role }: { organization: string; user: string; role: Role },
) =>
  db.sql`INSERT INTO members (organization_id, user_id, role) VALUES (${organization}, ${user}, ${role})
    ON CONFLICT (organization_id, user_id) DO NOTHING`;

/** Creates someone who hasn't signed in. Their first sign-in finds them by email, and brings their name. */
const createPerson = async (db: Database, email: string) => {
  const id = crypto.randomUUID();
  // Placed first, so that they never join the first organization if the rest of this fails.
  await markPlaced(db, id);
  await insertPerson(db, { id, name: email, email });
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
  await markPlaced(db, person.id);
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

export const removePerson = async (db: Database, organization: string, user: string) => {
  await markPlaced(db, user);
  await revokeKeysOf(db, organization, user);
  // Last, because only a member can be removed again when this fails halfway.
  await db.sql`DELETE FROM members WHERE organization_id = ${organization} AND user_id = ${user}`;
};
