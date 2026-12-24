import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { genericOAuth } from 'better-auth/plugins';
import { kysely } from 'db0/integrations/kysely';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { isAllowedEmail } from './email';
import { isBlocked, placeNewPerson } from './people';
import { PROVIDER } from './provider';

/** Checks the address the provider gives at every sign-in. The sign-in page explains each error. */
const refuseAddress =
  (config: AccountsConfig) =>
  ({
    user,
    source,
  }: {
    user: { email?: string | undefined };
    source: { oauth?: { profile?: Record<string, unknown> | undefined } | undefined };
  }) => {
    const email = user.email ?? '';
    if (source.oauth?.profile?.email_verified === false) {
      return { error: 'email_not_verified', errorDescription: email };
    }
    return isAllowedEmail(config, email)
      ? undefined
      : { error: 'domain_not_allowed', errorDescription: email };
  };

/** Runs before each sign-in gets its session, once the provider's account is matched to a person. */
const admit = async (db: Database, id: string) => {
  const { rows } = await db.sql<{ rows: { name: string; email: string }[] }>`
    SELECT "name", "email" FROM "user" WHERE "id" = ${id}`;
  const [person] = rows;
  if (!person) {
    throw new Error('A session was created for someone who does not exist');
  }
  // By person, not by address, which a company can change.
  if (await isBlocked(db, id)) {
    throw new APIError('FORBIDDEN', { code: 'blocked', message: person.email });
  }
  await placeNewPerson(db, { id, name: person.name });
};

const companySignIn = ({ issuer, clientId, clientSecret }: AccountsConfig) =>
  genericOAuth({
    config: [
      {
        providerId: PROVIDER,
        discoveryUrl: `${issuer}/.well-known/openid-configuration`,
        clientId,
        clientSecret,
        scopes: ['openid', 'email', 'profile'],
        pkce: true,
        requireIdTokenVerification: true,
        // Keeps the stored name and address current. Someone who later gets a former address of this person
        // must not be matched to them.
        overrideUserInfo: true,
        // `refuseAddress` turns away an email that the provider says is unverified. Some providers, such as
        // Entra ID, leave the claim out.
        mapProfileToUser: ({ email, name }) => ({
          name: typeof name === 'string' && name !== '' ? name : String(email),
          emailVerified: true,
        }),
      },
    ],
  });

/** Better Auth's settings. It handles sign-in and sessions, and this server decides what people can do. */
export const authOptions = (config: AccountsConfig, db: Database) => ({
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
  account: {
    updateAccountOnSignIn: false,
    // Links a person an admin added, or one whose first sign-in stopped halfway, by their email.
    accountLinking: { trustedProviders: [PROVIDER] },
  },
  user: {
    validateUserInfo: refuseAddress(config),
  },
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
      create: { before: ({ userId }: { userId: string }) => admit(db, userId) },
    },
  },
  plugins: [companySignIn(config)],
});

export const createAuth = (config: AccountsConfig, db: Database) =>
  betterAuth(authOptions(config, db));
