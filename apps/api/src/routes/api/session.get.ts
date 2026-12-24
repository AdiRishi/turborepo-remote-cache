import type { Session } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { readViewer } from '../../accounts/session';

/** Tells the dashboard whether accounts are on, and who is looking. */
export default defineHandler(async (event): Promise<Session> => {
  const { accounts } = event.context;
  return accounts
    ? {
        accounts: true,
        provider: accounts.config.providerName,
        inviteOnly: accounts.config.allowedDomains === undefined,
        viewer: (await readViewer(event, accounts)) ?? null,
      }
    : { accounts: false };
});
