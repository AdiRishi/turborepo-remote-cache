import { getMigrations } from 'better-auth/db/migration';
import { createDatabase } from 'db0';
import sqlite from 'db0/connectors/node-sqlite';
import { expect, test } from 'vitest';

import { authOptions } from '../src/accounts/auth';
import { ACCOUNTS_SCHEMA } from '../src/migrations';
import { migrate } from '../src/utils/migrate';

test('the migrations create every table and column that Better Auth uses', async () => {
  const db = createDatabase(sqlite({ name: ':memory:' }));
  await migrate(db, ACCOUNTS_SCHEMA);

  const { toBeCreated, toBeAdded } = await getMigrations(
    authOptions(
      {
        issuer: 'https://id.example.com',
        clientId: 'cache',
        clientSecret: 'secret',
        providerName: 'Okta',
        secret: 'jG7wq2LhX9sVb4nTzR6mKp8dYc3fUa5e',
        origin: 'https://cache.example.com',
        adminEmails: [],
        allowedDomains: undefined,
      },
      db,
    ),
  );

  expect({ toBeCreated, toBeAdded }).toEqual({ toBeCreated: [], toBeAdded: [] });
});
