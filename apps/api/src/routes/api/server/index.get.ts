import type { ServerOverview } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { readServerOverview } from '../../../accounts/organizations';
import { accountsOf } from '../../../accounts/request';

export default defineHandler((event): Promise<ServerOverview> =>
  readServerOverview(accountsOf(event)),
);
