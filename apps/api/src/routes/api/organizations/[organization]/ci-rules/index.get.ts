import type { CiRule } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { listCiRules } from '../../../../../accounts/ci-rules';
import { accountsOf, organizationOf } from '../../../../../accounts/request';

export default defineHandler((event): Promise<CiRule[]> =>
  listCiRules(accountsOf(event).db, organizationOf(event).id),
);
