import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { genericOAuth } from 'better-auth/plugins';

import type { CompanyConfig } from '../utils/config';
import type { Database } from '../utils/stats';
import type { SignedInPerson } from './auth';

import { accountIdOf, isAllowedEmail, isUnverified, mayJoin, settleAddress } from './address';
import { commonOptions } from './auth';
import { listMemberships, placeNewPerson } from './people';
import { PROVIDER } from './provider';

/** Checks the address the provider gives at every sign-in. The sign-in page explains each error. */
const refuseAddress =
  (config: CompanyConfig) =>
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

/** Refuses someone who may no longer be here, and gives a new person their first organization. */
const admitToCompany = async (config: CompanyConfig, db: Database, person: SignedInPerson) => {
  // An admin may have removed them, or withdrawn their invitation.
  if (!mayJoin(config, person.email) && (await listMemberships(db, person.id)).length === 0) {
    throw new APIError('FORBIDDEN', { code: 'not_invited', message: person.email });
  }
  await placeNewPerson(db, person);
};

const companySignIn = (config: CompanyConfig, db: Database) =>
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

export const companyOptions = (config: CompanyConfig, db: Database) => ({
  ...commonOptions(config, db, (person) => admitToCompany(config, db, person)),
  account: {
    updateAccountOnSignIn: false,
    // Links a person an admin added, or one whose first sign-in stopped halfway, by their email.
    accountLinking: { trustedProviders: [PROVIDER] },
  },
  user: { validateUserInfo: refuseAddress(config) },
  plugins: [companySignIn(config, db)],
});

export const createCompanyAuth = (config: CompanyConfig, db: Database) =>
  betterAuth(companyOptions(config, db));
