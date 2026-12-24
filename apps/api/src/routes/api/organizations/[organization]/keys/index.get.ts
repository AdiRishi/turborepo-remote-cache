import type { Key } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { listKeys } from '../../../../../accounts/keys';
import { accountsOf, organizationOf } from '../../../../../accounts/request';

/** Every key that opens the organization's cache, whoever it belongs to. */
export default defineHandler((event): Promise<Key[]> =>
  listKeys(accountsOf(event).db, organizationOf(event).id),
);
