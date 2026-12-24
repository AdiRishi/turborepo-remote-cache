import { getMigrations } from 'better-auth/db/migration';
import { createDatabase } from 'db0';
import sqlite from 'db0/connectors/node-sqlite';
import { expect, test } from 'vitest';

import { companyOptions } from '../src/accounts/company';
import { personalOptions } from '../src/accounts/personal';
import { ACCOUNTS_SCHEMA } from '../src/migrations';
import { migrate } from '../src/utils/migrate';

test('the migrations create every table and column that Better Auth uses', async () => {
  const db = createDatabase(sqlite({ name: ':memory:' }));
  await migrate(db, ACCOUNTS_SCHEMA);

  const hosted = {
    secret: 'jG7wq2LhX9sVb4nTzR6mKp8dYc3fUa5e',
    origin: 'https://cache.example.com',
  };
  const company = companyOptions(
    {
      ...hosted,
      kind: 'company',
      issuer: 'https://id.example.com',
      clientId: 'cache',
      clientSecret: 'secret',
      providerName: 'Okta',
      adminEmails: [],
      allowedDomains: undefined,
    },
    db,
  );
  const personal = personalOptions(
    {
      ...hosted,
      kind: 'personal',
      github: { clientId: 'cache', clientSecret: 'secret' },
      passkeys: true,
      setupCode: undefined,
    },
    db,
  );

  for (const options of [company, personal]) {
    const { toBeCreated, toBeAdded } = await getMigrations(options);
    expect({ toBeCreated, toBeAdded }).toEqual({ toBeCreated: [], toBeAdded: [] });
  }
});
