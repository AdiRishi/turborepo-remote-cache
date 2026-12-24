import { APIError } from 'better-auth/api';
import { kysely } from 'db0/integrations/kysely';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { isBlocked } from './people';
import { accountLabel } from './personal-address';

export interface SignedInPerson {
  id: string;
  name: string;
  email: string;
}

/** Runs before each sign-in gets its session, once it is matched to a person. */
const admit = async (db: Database, id: string) => {
  const { rows } = await db.sql<{ rows: SignedInPerson[] }>`
    SELECT "id", "name", "email" FROM "user" WHERE "id" = ${id}`;
  const [person] = rows;
  if (!person) {
    throw new Error('A session was created for someone who does not exist');
  }
  if (await isBlocked(db, id)) {
    throw new APIError('FORBIDDEN', { code: 'blocked', message: accountLabel(person.email) });
  }
  return person;
};

/**
 * Better Auth's settings. It handles sign-in and sessions, and this server decides what people can do.
 * `welcome` refuses someone who doesn't belong here, by throwing.
 */
export const commonOptions = (
  config: AccountsConfig,
  db: Database,
  welcome: (person: SignedInPerson, headers: Headers | undefined) => Promise<void>,
) => ({
  baseURL: config.origin,
  basePath: '/api/auth',
  secret: config.secret,
  telemetry: { enabled: false },
  database: {
    db: kysely(db),
    type: db.dialect === 'postgresql' ? ('postgres' as const) : ('sqlite' as const),
    // db0 shares one connection between requests, so a rollback could undo another request's writes.
    transaction: false,
  },
  advanced: { cookiePrefix: 'remote-cache', database: { validateSchema: false } },
  onAPIError: { errorURL: `${config.origin}/sign-in` },
  // Everyone signs in again each week, so nobody who has left the company can stay by visiting often.
  session: { expiresIn: 7 * 24 * 60 * 60, disableSessionRefresh: true },
  databaseHooks: {
    account: {
      create: {
        // Nothing here calls the provider for a person, so its tokens would only be secrets to leak.
        before: (account: object) =>
          Promise.resolve({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
      },
    },
    session: {
      create: {
        before: async (
          { userId }: { userId: string },
          context: { headers?: Headers | undefined } | null,
        ) => {
          await welcome(await admit(db, userId), context?.headers);
        },
      },
    },
  },
});
