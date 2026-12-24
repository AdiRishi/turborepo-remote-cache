import type { PendingInvitation } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { organizationOf, personalOf } from '../../../../../accounts/request';
import { listInvitations } from '../../../../../accounts/tickets';

export default defineHandler((event): Promise<PendingInvitation[]> =>
  listInvitations(personalOf(event).db, organizationOf(event).id),
);
