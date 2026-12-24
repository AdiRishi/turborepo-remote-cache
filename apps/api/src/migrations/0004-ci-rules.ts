import type { Migration } from './index';

/** Which repositories' workflows get keys, and the short-lived keys they got. */
const migration: Migration = async (db) => {
  await db.sql`CREATE TABLE IF NOT EXISTS ci_rules (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    repository TEXT NOT NULL,
    repository_id TEXT,
    branch TEXT,
    role TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`;
  await db.sql`CREATE INDEX IF NOT EXISTS ci_rules_repository ON ci_rules (repository)`;
  await db.sql`CREATE TABLE IF NOT EXISTS ci_keys (
    key_id TEXT PRIMARY KEY,
    rule_id TEXT NOT NULL,
    expires_at BIGINT NOT NULL
  )`;
};

export default migration;
