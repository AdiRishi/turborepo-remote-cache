import type { Passkey } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { listPasskeys } from '../../../accounts/passkeys';
import { personalOf, viewerOf } from '../../../accounts/request';

export default defineHandler((event): Promise<Passkey[]> =>
  listPasskeys(personalOf(event).db, viewerOf(event).id),
);
