import type { SocialProviders } from 'better-auth/social-providers';

import { APIError, getOAuthState } from 'better-auth/api';
import * as v from 'valibot';

import type { PersonalConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { accountLabel, githubAddress } from './personal-address';
import { findTicket } from './tickets';

/** Turns someone away at the end of a sign-in, when Better Auth has matched them to a person. */
export const notInvited = (email: string) =>
  new APIError('FORBIDDEN', { code: 'not_invited', message: accountLabel(email) });

const GitHubState = v.object({ ticket: v.string() });

/** The hash of the ticket someone brought to GitHub and back. The sign-in route put it there. */
export const ticketFromGitHub = async () => {
  const result = v.safeParse(GitHubState, await getOAuthState());
  return result.success ? result.output.ticket : undefined;
};

/** Creates nobody who has no ticket. People who are here already don't need one. */
export const refuseUninvited =
  (config: PersonalConfig, db: Database) =>
  async ({
    user,
    source,
  }: {
    user: { email?: string | undefined };
    source: { action: 'create-user' | 'link-account' | 'sign-in' };
  }) => {
    if (source.action !== 'create-user') {
      return undefined;
    }
    const ticket = await ticketFromGitHub();
    return ticket !== undefined && (await findTicket(config, db, ticket))
      ? undefined
      : { error: 'not_invited', errorDescription: accountLabel(user.email ?? '') };
  };

export const githubSignIn = ({ github }: PersonalConfig): SocialProviders =>
  github
    ? {
        github: {
          ...github,
          // The server never reads anyone's addresses, so it doesn't ask GitHub for them.
          disableDefaultScope: true,
          overrideUserInfoOnSignIn: true,
          mapProfileToUser: ({ id, login }) => ({
            email: githubAddress(id, login),
            emailVerified: true,
          }),
        },
      }
    : {};
