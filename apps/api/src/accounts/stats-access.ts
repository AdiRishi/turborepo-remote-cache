import type { H3Event } from 'nitro';

import { DEFAULT_ORGANIZATION } from '@turborepo-remote-cache/dashboard/contract';
import { HTTPError } from 'nitro';

import { useAccounts } from './accounts';
import { forbidCaching } from './request';
import { readViewer } from './session';

/**
 * Stats are public until accounts are on. After that they need a member of their organization, which this
 * returns so that nothing else is counted. Without one in the address, they are the first organization's.
 */
export const requireStatsAccess = async (event: H3Event, organization = DEFAULT_ORGANIZATION) => {
  const accounts = await useAccounts(event);
  if (!accounts) {
    return undefined;
  }
  forbidCaching(event);
  const viewer = await readViewer(event, accounts);
  if (!viewer) {
    throw new HTTPError({ status: 401, message: 'Sign in first' });
  }
  if (!viewer.organizations.some(({ id }) => id === organization)) {
    throw new HTTPError({ status: 403, message: 'These stats belong to another organization' });
  }
  return organization;
};
