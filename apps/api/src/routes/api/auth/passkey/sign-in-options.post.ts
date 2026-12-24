import { defineHandler } from 'nitro';

import { passkeysOf } from '../../../../accounts/request';

export default defineHandler(async (event) => {
  const { auth } = await passkeysOf(event);
  return auth.api.generatePasskeyAuthenticationOptions({
    headers: event.req.headers,
    asResponse: true,
  });
});
