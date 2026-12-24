import type { Schema } from '../migrations';
import type { Database } from './stats';

/**
 * Runs the migrations the database hasn't applied yet, in order, and records each one after it
 * succeeds. On an up-to-date database this is one `CREATE TABLE IF NOT EXISTS` and one `SELECT`.
 */
export const migrate = async (db: Database, { history, migrations }: Schema) => {
  await db.sql`CREATE TABLE IF NOT EXISTS {${history}} (
    version INTEGER PRIMARY KEY,
    applied_at BIGINT NOT NULL
  )`;
  const { rows } = await db.sql<{ rows: { version: number | string | null }[] }>`
    SELECT MAX(version) AS version FROM {${history}}`;
  const applied = Number(rows[0]?.version ?? 0);

  for (const [index, migration] of migrations.entries()) {
    const version = index + 1;
    if (version > applied) {
      await migration(db);
      await db.sql`INSERT INTO {${history}} (version, applied_at)
        VALUES (${version}, ${Date.now()})
        ON CONFLICT (version) DO NOTHING`;
    }
  }
};

/**
 * Migrates once per isolate. Requests that arrive meanwhile wait for the same run, and a failed run is retried
 * by the next request.
 */
export const migrateOnce = (schema: Schema) => {
  let migrated: Promise<void> | undefined;
  return (db: Database) => {
    migrated ??= migrate(db, schema).catch((error: unknown) => {
      migrated = undefined;
      throw error;
    });
    return migrated;
  };
};
