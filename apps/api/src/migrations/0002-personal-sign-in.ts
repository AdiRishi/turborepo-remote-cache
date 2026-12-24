import type { Migration } from './index';

/** The tables for GitHub and passkey sign-in, invitation links, and the server admins that a setup code makes. */
const migration: Migration = async (db) => {
  await db.sql`CREATE TABLE IF NOT EXISTS "passkey" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT,
    "publicKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
    "credentialID" TEXT NOT NULL UNIQUE,
    "counter" INTEGER NOT NULL,
    "deviceType" TEXT NOT NULL,
    "backedUp" BOOLEAN NOT NULL,
    "transports" TEXT,
    "createdAt" TIMESTAMPTZ,
    "aaguid" TEXT
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS "passkey_userId_idx" ON "passkey" ("userId")`;
  await db.sql`CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    ticket TEXT NOT NULL UNIQUE,
    organization_id TEXT NOT NULL,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    invited_by TEXT NOT NULL,
    expires_at BIGINT NOT NULL,
    used_by TEXT
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS invitations_organization_id ON invitations (organization_id)`;
  // The primary key is what makes a setup code work once.
  await db.sql`CREATE TABLE IF NOT EXISTS server_admins (
    ticket TEXT PRIMARY KEY,
    user_id TEXT NOT NULL
  )`;
};

export default migration;
