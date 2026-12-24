import type { components } from '@turborepo-remote-cache/spec';

import { defineHandler } from 'nitro';

// `turbo` 2.11.11 and later skip uploads for the whole run when the status says `readOnly`.
type CachingStatus = components['schemas']['CachingStatusResponse'] & { readOnly?: true };

export default defineHandler(({ context }): CachingStatus =>
  context.access === 'full' ? { status: 'enabled' } : { status: 'enabled', readOnly: true },
);
