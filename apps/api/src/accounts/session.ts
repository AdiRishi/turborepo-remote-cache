import type { Membership, Viewer } from '@turborepo-remote-cache/dashboard/contract';
import type { H3Event } from 'nitro';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { ACCOUNTS_SCHEMA } from '../migrations';
import { configError, readAccountsConfig } from '../utils/config';
import { eventEnv } from '../utils/env';
import { migrateOnce } from '../utils/migrate';
import { useStatsDatabase } from '../utils/stats';
import { isAllowedEmail } from './address';
import { isBlocked, listMemberships } from './people';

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

const loadAuth = async ({ config, db }: Accounts) => {
  // Servers without accounts never load Better Auth.
  const { createAuth } = await import('./auth');
  return createAuth(config, db);
};

let cached: { key: string; auth: ReturnType<typeof loadAuth> } | undefined;

/** Better Auth reads the provider's settings over the network when it starts, so each isolate keeps one. */
export const useAuth = (accounts: Accounts) => {
  const key = JSON.stringify(accounts.config);
  if (cached?.key !== key) {
    cached = { key, auth: loadAuth(accounts) };
  }
  return cached.auth;
};

const listOrganizations = async (db: Database): Promise<Membership[]> => {
  const { rows } = await db.sql<{ rows: { id: string; name: string }[] }>`
    SELECT id, name FROM organizations ORDER BY created_at, id`;
  return rows.map(({ id, name }) => ({ id, name, role: 'admin' }));
};

/** The person this request's session cookie belongs to, unless they could no longer sign in. */
export const readViewer = async (
  event: H3Event,
  accounts: Accounts,
): Promise<Viewer | undefined> => {
  const auth = await useAuth(accounts);
  const session = await auth.api.getSession({ headers: new Headers(event.req.headers) });
  if (!session) {
    return undefined;
  }
  const { id, name, email } = session.user;
  if (!isAllowedEmail(accounts.config, email) || (await isBlocked(accounts.db, id))) {
    return undefined;
  }
  const serverAdmin = accounts.config.adminEmails.includes(email);
  return {
    id,
    name,
    email,
    serverAdmin,
    organizations: serverAdmin
      ? await listOrganizations(accounts.db)
      : await listMemberships(accounts.db, id),
  };
};
