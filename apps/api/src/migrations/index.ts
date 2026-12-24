import type { Database } from '../utils/stats';

import accountsTables from './0001-accounts-tables';
import statsTables from './0001-stats-tables';
import personalSignIn from './0002-personal-sign-in';
import keys from './0003-keys';
import ciRules from './0004-ci-rules';

/**
 * Changes a schema from one version to the next. It can create or alter tables and move
 * data with `db.sql`, and must run on SQLite (D1, node:sqlite, libSQL) and PostgreSQL.
 */
export type Migration = (db: Database) => Promise<void>;

/**
 * The tables of one part of the server, and the table that records which migrations have run.
 *
 * `migrations` holds every one, oldest first. A migration's version is its position there, so only append:
 * never edit, reorder, or remove a migration that has shipped.
 *
 * Isolates that start together after a deploy can run the same migration at the same time, and D1 has
 * no transactions to stop them. Write each migration so that running it twice is harmless: `IF NOT
 * EXISTS` for DDL, `ON CONFLICT DO NOTHING` for copied rows, and updates that are safe to repeat.
 *
 * The previous release keeps serving requests while a deploy rolls out, so add tables, columns with
 * defaults, and backfills. Drop or rename only in a later release, once no code reads the old shape.
 */
export interface Schema {
  history: string;
  migrations: readonly Migration[];
}

export const STATS_SCHEMA: Schema = { history: 'schema_migrations', migrations: [statsTables] };

/**
 * Kept apart so that a server without accounts never creates these tables. Their names are common, and another
 * app in the same database may already use them.
 */
export const ACCOUNTS_SCHEMA: Schema = {
  history: 'accounts_migrations',
  migrations: [accountsTables, personalSignIn, keys, ciRules],
};
