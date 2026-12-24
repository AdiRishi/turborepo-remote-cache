import { defineHandler } from 'nitro';

import { listActivity } from '../../../../accounts/organizations';
import { accountsOf, organizationOf } from '../../../../accounts/request';

export default defineHandler((event) =>
  listActivity(accountsOf(event).db, organizationOf(event).id),
);
