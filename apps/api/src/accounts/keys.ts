import type { Key, KeyRole, Role } from '@turborepo-remote-cache/dashboard/contract';

import { DEFAULT_ORGANIZATION, KEY_ROLES, ROLES } from '@turborepo-remote-cache/dashboard/contract';
import { createHash, randomBytes } from 'node:crypto';
import * as v from 'valibot';

import type { AccountsConfig, ServerTokens } from '../utils/config';
import type { Database } from '../utils/stats';

import { isAccepted } from './accepted';

const DAY = 24 * 60 * 60 * 1000;

export const NewKeyFields = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(60)),
  role: v.picklist(KEY_ROLES),
});

export const daysFromNow = (days: number) => Date.now() + days * DAY;

// PostgreSQL returns BIGINT as a string.
const time = (value: number | string | null) => (value === null ? null : Number(value));

const hashKey = (key: string) => createHash('sha256').update(key).digest('base64url');

/** The end of a key, to tell keys apart without showing one. A short token would lose too much of itself. */
const hintOf = (key: string) => (key.length >= 16 ? key.slice(-4) : '');

const rank = (role: Role) => ROLES.indexOf(role);

/** Whether someone with `role` in an organization can have a key that does this. */
export const mayHold = (role: Role, key: KeyRole) => rank(key) <= rank(role);

interface StoredKey {
  id: string;
  organization: string;
  organizationName: string;
  role: KeyRole;
  cleanup: boolean | number;
  userId: string | null;
  lastUsedAt: number | string | null;
  memberRole: Role | null;
  userName: string | null;
  email: string | null;
  expiresAt: number | string | null;
  blocked: string | null;
  ciRule: string | null;
  ciRole: KeyRole | null;
  adminTicket: string | null;
}

/** What a key's owner can do in its organization now, or `undefined` when they don't belong there any more. */
const ownerRole = (config: AccountsConfig, key: StoredKey): Role | undefined => {
  if (key.ciRule !== null) {
    // The rule that a workflow got it with. Without the rule, the key goes too.
    return key.ciRole ?? undefined;
  }
  if (key.userId === null) {
    return key.role;
  }
  if (key.email === null || key.blocked !== null || !isAccepted(config, key.email)) {
    return undefined;
  }
  const serverAdmin =
    config.kind === 'company' ? config.adminEmails.includes(key.email) : key.adminTicket !== null;
  return serverAdmin ? 'admin' : (key.memberRole ?? undefined);
};

export interface KeyAccess {
  id: string;
  /** The person it belongs to, or `null` when it belongs to the organization. */
  user: { id: string; name: string; email: string } | null;
  organization: string;
  organizationName: string;
  expiresAt: number | null;
  writes: boolean;
  cleans: boolean;
  /** Whether to record that the key was used, which happens at most once a day. */
  unrecorded: boolean;
}

/** What a key allows now. It never allows more than its owner can do, whatever it allowed when it was made. */
export const findKey = async (
  { config, db }: { config: AccountsConfig; db: Database },
  key: string,
): Promise<KeyAccess | undefined> => {
  const now = Date.now();
  const { rows } = await db.sql<{ rows: StoredKey[] }>`
    SELECT keys.id, keys.organization_id AS organization, organizations.name AS "organizationName",
      keys.role, keys.cleanup, keys.user_id AS "userId", keys.last_used_at AS "lastUsedAt",
      keys.expires_at AS "expiresAt", members.role AS "memberRole",
      "user"."name" AS "userName", "user"."email" AS email, blocked_users.user_id AS blocked,
      ci_keys.rule_id AS "ciRule", ci_rules.role AS "ciRole",
      (SELECT MIN(ticket) FROM server_admins WHERE server_admins.user_id = keys.user_id) AS "adminTicket"
    FROM keys
    JOIN organizations ON organizations.id = keys.organization_id
    LEFT JOIN members
      ON members.organization_id = keys.organization_id AND members.user_id = keys.user_id
    LEFT JOIN "user" ON "user"."id" = keys.user_id
    LEFT JOIN blocked_users ON blocked_users.user_id = keys.user_id
    LEFT JOIN ci_keys ON ci_keys.key_id = keys.id
    LEFT JOIN ci_rules ON ci_rules.id = ci_keys.rule_id
    WHERE keys.hash = ${hashKey(key)} AND keys.revoked_at IS NULL
      AND (keys.expires_at IS NULL OR keys.expires_at > ${now})`;
  const [stored] = rows;
  const role = stored && ownerRole(config, stored);
  if (!stored || role === undefined) {
    return undefined;
  }
  return {
    id: stored.id,
    user:
      stored.userId === null
        ? null
        : { id: stored.userId, name: stored.userName ?? '', email: stored.email ?? '' },
    organization: stored.organization,
    organizationName: stored.organizationName,
    expiresAt: time(stored.expiresAt),
    writes: stored.role === 'writer' && mayHold(role, 'writer'),
    cleans: Boolean(stored.cleanup),
    unrecorded: stored.lastUsedAt === null || Number(stored.lastUsedAt) < now - DAY,
  };
};

export const recordKeyUse = (db: Database, id: string) =>
  db.sql`UPDATE keys SET last_used_at = ${Date.now()} WHERE id = ${id}`;

interface NewKey {
  organization: string;
  /** The person it belongs to, or `null` when it belongs to the organization. */
  user: string | null;
  name: string;
  role: KeyRole;
  expiresAt: number | null;
}

const insertKey = (
  db: Database,
  secret: string,
  {
    id = crypto.randomUUID(),
    organization,
    user,
    name,
    role,
    expiresAt,
    cleanup = false,
  }: NewKey & { id?: string; cleanup?: boolean },
) =>
  db.sql`INSERT INTO keys
      (id, hash, organization_id, user_id, name, role, cleanup, hint, created_at, expires_at)
    VALUES (${id}, ${hashKey(secret)}, ${organization}, ${user}, ${name}, ${role},
      ${cleanup ? 1 : 0} = 1, ${hintOf(secret)}, ${Date.now()}, ${expiresAt})
    ON CONFLICT (hash) DO NOTHING`;

/** Creates a key and returns it. Nothing can show it again. */
export const createKey = async (db: Database, key: NewKey & { id?: string }) => {
  // The prefix lets secret scanners recognize a key that was committed by mistake.
  const secret = `trc_${randomBytes(32).toString('base64url')}`;
  await insertKey(db, secret, key);
  return secret;
};

const IMPORTED = { write: 'TURBO_TOKEN', read: 'TURBO_READ_TOKEN' } as const;

const importToken = async (db: Database, token: string, name: string, writes: boolean) => {
  const role = writes ? 'writer' : 'reader';
  const shared = { organization: DEFAULT_ORGANIZATION, user: null, expiresAt: null };
  await insertKey(db, token, { ...shared, name, role, cleanup: writes });
  // A token can move from one setting to the other. A key that someone made is not the settings' to change.
  await db.sql`UPDATE keys SET name = ${name}, role = ${role}, cleanup = ${writes ? 1 : 0} = 1
    WHERE hash = ${hashKey(token)} AND user_id IS NULL AND name <> ${name}
      AND name IN (${IMPORTED.write}, ${IMPORTED.read})`;
};

/**
 * Turns the tokens from before accounts into keys of the first organization, so that every machine keeps
 * working. A revoked one stays in the table, so the token doesn't come back while it is still in the settings.
 */
export const importTokens = async (
  db: Database,
  { TURBO_TOKEN, TURBO_READ_TOKEN }: ServerTokens,
) => {
  if (TURBO_TOKEN !== undefined) {
    await importToken(db, TURBO_TOKEN, IMPORTED.write, true);
  }
  if (TURBO_READ_TOKEN !== undefined) {
    await importToken(db, TURBO_READ_TOKEN, IMPORTED.read, false);
  }
};

/**
 * The keys that still exist, the newest first: all of an organization's, or only one person's in it. The ones
 * that workflows get for a job aren't here, because their rule is what admins manage.
 */
export const listKeys = async (
  db: Database,
  organization: string,
  user?: string,
): Promise<Key[]> => {
  const { rows } = await db.sql<{
    rows: (Pick<Key, 'id' | 'name' | 'role' | 'hint'> & {
      userId: string | null;
      owner: string | null;
      cleanup: boolean | number;
      createdAt: number | string;
      expiresAt: number | string | null;
      lastUsedAt: number | string | null;
    })[];
  }>`SELECT keys.id, keys.name, keys.role, keys.hint, keys.cleanup, keys.user_id AS "userId",
      "user"."name" AS owner, keys.created_at AS "createdAt", keys.expires_at AS "expiresAt",
      keys.last_used_at AS "lastUsedAt" FROM keys
    LEFT JOIN "user" ON "user"."id" = keys.user_id
    WHERE keys.organization_id = ${organization} AND keys.revoked_at IS NULL
      AND (${user ?? ''} = '' OR keys.user_id = ${user ?? ''})
      AND NOT EXISTS (SELECT 1 FROM ci_keys WHERE ci_keys.key_id = keys.id)
    ORDER BY keys.created_at DESC, keys.id`;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    role: row.role,
    hint: row.hint,
    cleanup: Boolean(row.cleanup),
    owner: row.userId === null ? null : { id: row.userId, name: row.owner ?? '' },
    createdAt: Number(row.createdAt),
    expiresAt: time(row.expiresAt),
    lastUsedAt: time(row.lastUsedAt),
  }));
};

/** Ends a key for good, and returns its name and organization. `user` limits it to that person's own keys. */
export const revokeKey = async (
  db: Database,
  id: string,
  { organization = '', user = '' }: { organization?: string; user?: string },
) => {
  const { rows } = await db.sql<{ rows: { name: string; organization: string }[] }>`
    UPDATE keys SET revoked_at = ${Date.now()}
    WHERE id = ${id} AND revoked_at IS NULL
      AND (${organization} = '' OR organization_id = ${organization})
      AND (${user} = '' OR user_id = ${user})
    RETURNING name, organization_id AS organization`;
  return rows[0];
};

/** Ends the key that a person logged in with, even while they are blocked and it opens nothing. */
export const revokeLogin = async (db: Database, secret: string) => {
  const { rows } = await db.sql<{ rows: { name: string; organization: string; person: string }[] }>`
    UPDATE keys SET revoked_at = ${Date.now()}
    WHERE hash = ${hashKey(secret)} AND user_id IS NOT NULL AND revoked_at IS NULL
    RETURNING name, organization_id AS organization,
      (SELECT "name" FROM "user" WHERE "id" = keys.user_id) AS person`;
  return rows[0];
};

/** Ends the keys someone has in an organization, so that they stay ended if the person is added again. */
export const revokeKeysOf = (db: Database, organization: string, user: string) =>
  db.sql`UPDATE keys SET revoked_at = ${Date.now()}
    WHERE organization_id = ${organization} AND user_id = ${user} AND revoked_at IS NULL`;
