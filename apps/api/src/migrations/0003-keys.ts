import type { Migration } from './index';

/** The keys that `turbo` sends as its token. Only their hashes are stored. */
const migration: Migration = async (db) => {
  await db.sql`CREATE TABLE IF NOT EXISTS keys (
    id TEXT PRIMARY KEY,
    hash TEXT NOT NULL UNIQUE,
    organization_id TEXT NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    cleanup BOOLEAN NOT NULL,
    hint TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    expires_at BIGINT,
    last_used_at BIGINT,
    revoked_at BIGINT
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS keys_organization_id ON keys (organization_id)`;
  await db.sql`CREATE INDEX IF NOT EXISTS keys_user_id ON keys (user_id)`;
};

export default migration;
