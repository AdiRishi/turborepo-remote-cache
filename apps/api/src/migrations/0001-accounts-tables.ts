import type { Migration } from './index';

/**
 * The tables Better Auth defines for sign-in and sessions. `tests/accounts-schema.test.ts` fails when an
 * upgrade needs more than they have.
 */
const createSignInTables: Migration = async (db) => {
  await db.sql`CREATE TABLE IF NOT EXISTS "user" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL UNIQUE,
    "emailVerified" BOOLEAN NOT NULL,
    "image" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "updatedAt" TIMESTAMPTZ NOT NULL
  )`;
  await db.sql`CREATE TABLE IF NOT EXISTS "session" (
    "id" TEXT PRIMARY KEY,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "token" TEXT NOT NULL UNIQUE,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "updatedAt" TIMESTAMPTZ NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId")`;
  await db.sql`CREATE TABLE IF NOT EXISTS "account" (
    "id" TEXT PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ,
    "refreshTokenExpiresAt" TIMESTAMPTZ,
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "updatedAt" TIMESTAMPTZ NOT NULL
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId")`;
  // Better Auth refuses someone with two of these, which two first sign-ins at once would otherwise create.
  await db.sql`CREATE UNIQUE INDEX IF NOT EXISTS "account_provider_idx" ON "account" ("providerId", "accountId")`;
  await db.sql`CREATE TABLE IF NOT EXISTS "verification" (
    "id" TEXT PRIMARY KEY,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "updatedAt" TIMESTAMPTZ NOT NULL
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier")`;
};

const createOrganizationTables: Migration = async (db) => {
  await db.sql`CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`;
  await db.sql`INSERT INTO organizations (id, name, created_at) VALUES ('default', 'Default', ${Date.now()})
    ON CONFLICT (id) DO NOTHING`;
  await db.sql`CREATE TABLE IF NOT EXISTS members (
    organization_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    PRIMARY KEY (organization_id, user_id)
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS members_user_id ON members (user_id)`;
  // People whose first organization is settled, so that someone who is removed isn't added again.
  await db.sql`CREATE TABLE IF NOT EXISTS placed_users (user_id TEXT PRIMARY KEY)`;
  await db.sql`CREATE TABLE IF NOT EXISTS blocked_users (
    user_id TEXT PRIMARY KEY,
    blocked_at BIGINT NOT NULL
  )`;
  await db.sql`CREATE TABLE IF NOT EXISTS activity (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    at BIGINT NOT NULL,
    actor TEXT NOT NULL,
    change TEXT NOT NULL
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS activity_organization_at ON activity (organization_id, at)`;
};

/** Creates the tables for accounts, which nothing uses until sign-in is configured. */
const migration: Migration = async (db) => {
  await createSignInTables(db);
  await createOrganizationTables(db);
};

export default migration;
