import type { H3Event } from 'nitro';

import { HTTPError } from 'nitro';

import { bearerToken } from '../utils/access';
import { useAccounts } from './accounts';
import { findKey } from './keys';
import { forbidCaching } from './request';

/**
 * The key that `turbo login` and `turbo logout` ask Vercel's user API about. A server without accounts doesn't
 * have that API. `key` is missing when it was revoked, has ended, or never existed.
 */
export const readTurboKey = async (event: H3Event) => {
  forbidCaching(event);
  const accounts = await useAccounts(event);
  if (!accounts) {
    throw new HTTPError({ status: 404, message: 'Accounts are not turned on' });
  }
  const token = bearerToken(event);
  if (token === undefined) {
    throw new HTTPError({ status: 401, message: 'Missing bearer token' });
  }
  return { db: accounts.db, token, key: await findKey(accounts, token) };
};
