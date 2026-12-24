import type { GithubProfile, SocialProviders } from 'better-auth/social-providers';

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

const GitHubUser = v.custom<GithubProfile>((input) =>
  v.is(v.looseObject({ id: v.number(), login: v.string() }), input),
);

/** Reads only the public profile. Better Auth would also read the person's email addresses when it can. */
const readGitHubUser = async ({ accessToken }: { accessToken?: string | undefined }) => {
  const response = await fetch('https://api.github.com/user', {
    headers: { authorization: `Bearer ${accessToken}`, 'user-agent': 'turborepo-remote-cache' },
  });
  if (!response.ok) {
    return null;
  }
  const profile = v.parse(GitHubUser, await response.json());
  const { id, login } = profile;
  // Many people leave their name out.
  const name = v.parse(v.fallback(v.pipe(v.string(), v.trim(), v.nonEmpty()), login), profile.name);
  return {
    user: { name, email: githubAddress(id, login), emailVerified: true },
    data: profile,
  };
};

export const githubSignIn = ({ github }: PersonalConfig): SocialProviders =>
  github
    ? {
        github: {
          ...github,
          disableDefaultScope: true,
          overrideUserInfoOnSignIn: true,
          getUserInfo: readGitHubUser,
        },
      }
    : {};
