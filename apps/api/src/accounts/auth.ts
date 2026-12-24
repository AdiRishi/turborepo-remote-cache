import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { genericOAuth } from 'better-auth/plugins';
import { kysely } from 'db0/integrations/kysely';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { accountIdOf, isAllowedEmail, isUnverified, mayJoin, settleAddress } from './address';
import { isBlocked, listMemberships, placeNewPerson } from './people';
import { PROVIDER } from './provider';

/** Checks the address the provider gives at every sign-in. The sign-in page explains each error. */
const refuseAddress =
  (config: AccountsConfig) =>
  ({
    user,
    source,
  }: {
    user: { email?: string | undefined };
    source: {
      action: 'create-user' | 'link-account' | 'sign-in';
      oauth?: { profile?: Record<string, unknown> | undefined } | undefined;
    };
  }) => {
    const email = user.email ?? '';
    if (isUnverified(source.oauth?.profile)) {
      return { error: 'email_not_verified', errorDescription: email };
    }
    if (!isAllowedEmail(config, email)) {
      return { error: 'domain_not_allowed', errorDescription: email };
    }
    return source.action === 'create-user' && !mayJoin(config, email)
      ? { error: 'not_invited', errorDescription: email }
      : undefined;
  };

/** Runs before each sign-in gets its session, once the provider's account is matched to a person. */
const admit = async (config: AccountsConfig, db: Database, id: string) => {
  const { rows } = await db.sql<{ rows: { name: string; email: string }[] }>`
    SELECT "name", "email" FROM "user" WHERE "id" = ${id}`;
  const [person] = rows;
  if (!person) {
    throw new Error('A session was created for someone who does not exist');
  }
  if (await isBlocked(db, id)) {
    throw new APIError('FORBIDDEN', { code: 'blocked', message: person.email });
  }
  // An admin may have removed them, or withdrawn their invitation.
  if (!mayJoin(config, person.email) && (await listMemberships(db, id)).length === 0) {
    throw new APIError('FORBIDDEN', { code: 'not_invited', message: person.email });
  }
  await placeNewPerson(db, { id, name: person.name });
};

const companySignIn = (config: AccountsConfig, db: Database) =>
  genericOAuth({
    config: [
      {
        providerId: PROVIDER,
        discoveryUrl: `${config.issuer}/.well-known/openid-configuration`,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        // OAuth requires every provider to accept this. Sending the secret in the body is optional for them.
        authentication: 'basic',
        scopes: ['openid', 'email', 'profile'],
        pkce: true,
        requireIdTokenVerification: true,
        overrideUserInfo: true,
        // Better Auth refuses a sign-in without one.
        accountSubject: ({ profile: { sub } }) => (sub ? accountIdOf(config, String(sub)) : ''),
        // This runs once the provider's token is verified, and before Better Auth looks for the person.
        // `refuseAddress` then turns away the addresses skipped here. Some providers, such as Entra ID, don't
        // say whether an address is verified.
        mapProfileToUser: async (profile) => {
          const { sub, name } = profile;
          const email = (profile.email ?? '').toLowerCase();
          if (sub && !isUnverified(profile) && isAllowedEmail(config, email)) {
            await settleAddress(config, db, { subject: String(sub), email });
          }
          return {
            name: typeof name === 'string' && name !== '' ? name : email,
            emailVerified: true,
          };
        },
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
  // Everyone signs in again each week, so nobody who has left the company can stay by visiting often.
  session: { expiresIn: 7 * 24 * 60 * 60, disableSessionRefresh: true },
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
      create: { before: ({ userId }: { userId: string }) => admit(config, db, userId) },
    },
  },
  plugins: [companySignIn(config, db)],
});

export const createAuth = (config: AccountsConfig, db: Database) =>
  betterAuth(authOptions(config, db));
