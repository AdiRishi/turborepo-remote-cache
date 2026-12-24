import { betterAuth } from 'better-auth';
import { genericOAuth } from 'better-auth/plugins';
import { kysely } from 'db0/integrations/kysely';

import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { isAllowedEmail } from './email';
import { isBlocked, joinDefaultOrganization } from './people';
import { PROVIDER } from './provider';

/** Runs on every sign-in, with the address the provider gave this time. The sign-in page explains each error. */
const refuseSignIn =
  (config: AccountsConfig, db: Database) =>
  async ({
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
    if (!isAllowedEmail(config, email)) {
      return { error: 'domain_not_allowed', errorDescription: email };
    }
    return (await isBlocked(db, email)) ? { error: 'blocked', errorDescription: email } : undefined;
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
        // `refuseSignIn` turns away an email that the provider says is unverified. Some providers, such as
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
    accountLinking: { trustedProviders: [PROVIDER], updateUserInfoOnLink: true },
  },
  user: {
    validateUserInfo: refuseSignIn(config, db),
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
    user: {
      create: {
        after: (user: { id: string; name: string }) => joinDefaultOrganization(db, user),
      },
    },
  },
  plugins: [companySignIn(config)],
});

export const createAuth = (config: AccountsConfig, db: Database) =>
  betterAuth(authOptions(config, db));
