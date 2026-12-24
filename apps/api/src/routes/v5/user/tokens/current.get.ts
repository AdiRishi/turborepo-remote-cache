import { defineHandler } from 'nitro';

import { readTurboKey } from '../../../../accounts/turbo-user';

/**
 * Whether a key still works. `turbo login` keeps the one it has when it does. An error here would make `turbo`
 * give up, so a key that doesn't work is one that ended long ago, and `turbo` asks for a new one.
 */
export default defineHandler(async (event) => {
  const { key } = await readTurboKey(event);
  const expiresAt = key ? key.expiresAt : 1;
  return {
    token: { scopes: [{ type: 'user', ...(expiresAt !== null && { expiresAt }) }], activeAt: 0 },
  };
});
