import type { Session, SignInMethods } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import type { Accounts } from '../../accounts/accounts';

import { readViewer } from '../../accounts/session';
import { isSetupOpen } from '../../accounts/tickets';

const readSignInMethods = async ({ config, db }: Accounts): Promise<SignInMethods> =>
  config.kind === 'company'
    ? {
        kind: 'company',
        provider: config.providerName,
        inviteOnly: config.allowedDomains === undefined,
      }
    : {
        kind: 'personal',
        github: config.github !== undefined,
        passkeys: config.passkeys,
        setup: await isSetupOpen(config, db),
      };

/** Tells the dashboard whether accounts are on, how people sign in, and who is looking. */
export default defineHandler(async (event): Promise<Session> => {
  const { accounts } = event.context;
  return accounts
    ? {
        accounts: true,
        signIn: await readSignInMethods(accounts),
        viewer: (await readViewer(event, accounts)) ?? null,
      }
    : { accounts: false };
});
