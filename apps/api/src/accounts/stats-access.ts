import type { H3Event } from 'nitro';

import { DEFAULT_ORGANIZATION } from '@turborepo-remote-cache/dashboard/contract';
import { HTTPError } from 'nitro';

import { useAccounts } from './accounts';
import { forbidCaching } from './request';
import { readViewer } from './session';

/** Stats are public until accounts are on. They belong to the first organization, so they then need a member. */
export const requireStatsAccess = async (event: H3Event) => {
  const accounts = await useAccounts(event);
  if (!accounts) {
    return;
  }
  forbidCaching(event);
  const viewer = await readViewer(event, accounts);
  if (!viewer) {
    throw new HTTPError({ status: 401, message: 'Sign in first' });
  }
  if (!viewer.organizations.some(({ id }) => id === DEFAULT_ORGANIZATION)) {
    throw new HTTPError({ status: 403, message: 'These stats belong to another organization' });
  }
};
