import type { H3Event } from 'nitro';

import type { AccountsConfig, ServerTokens } from '../utils/config';
import type { Database } from '../utils/stats';

import { ACCOUNTS_SCHEMA } from '../migrations';
import { configError, readAccountsConfig, readOptionalTokens } from '../utils/config';
import { eventEnv } from '../utils/env';
import { migrateOnce } from '../utils/migrate';
import { useStatsDatabase } from '../utils/stats';
import { importTokens } from './keys';

export interface Accounts {
  config: AccountsConfig;
  db: Database;
}

const migrateAccounts = migrateOnce(ACCOUNTS_SCHEMA);

let imported: { tokens: string; done: Promise<void> } | undefined;

/** Imports the tokens once per isolate. A failed run is retried by the next request. */
const importOnce = (db: Database, settings: ServerTokens) => {
  const tokens = JSON.stringify(settings);
  if (imported?.tokens !== tokens) {
    const done = importTokens(db, settings).catch((error: unknown) => {
      imported = undefined;
      throw error;
    });
    imported = { tokens, done };
  }
  return imported.done;
};

/** The settings and database that accounts use, or `undefined` when the server only uses tokens. */
export const useAccounts = async (event: H3Event): Promise<Accounts | undefined> => {
  const env = eventEnv(event);
  const config = readAccountsConfig(env);
  if (!config) {
    return undefined;
  }
  const db = await useStatsDatabase();
  if (!db) {
    throw configError(
      'accounts need a database. Bind STATS_DB, or configure one in nitro.config.ts',
    );
  }
  await migrateAccounts(db);
  await importOnce(db, readOptionalTokens(env));
  return { config, db };
};
