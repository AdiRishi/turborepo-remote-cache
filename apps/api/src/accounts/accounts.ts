import type { H3Event } from 'nitro';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { ACCOUNTS_SCHEMA } from '../migrations';
import { configError, readAccountsConfig } from '../utils/config';
import { eventEnv } from '../utils/env';
import { migrateOnce } from '../utils/migrate';
import { useStatsDatabase } from '../utils/stats';

export interface Accounts {
  config: AccountsConfig;
  db: Database;
}

const migrateAccounts = migrateOnce(ACCOUNTS_SCHEMA);

/** The settings and database that accounts use, or `undefined` when the server only uses tokens. */
export const useAccounts = async (event: H3Event): Promise<Accounts | undefined> => {
  const config = readAccountsConfig(eventEnv(event));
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
  return { config, db };
};
