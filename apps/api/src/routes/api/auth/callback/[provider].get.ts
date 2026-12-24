import { defineHandler } from 'nitro';

import { useAuth } from '../../../../accounts/instances';
import { accountsOf, signInFailed } from '../../../../accounts/request';

/** Where the company's sign-in page, or GitHub, sends the browser back to. */
export default defineHandler(async (event) => {
  const { origin } = accountsOf(event).config;
  const auth = await useAuth(accountsOf(event));
  // A proxy in front of the server can change the address, and Better Auth matches it against its own.
  const url = new URL(event.url.pathname + event.url.search, origin);
  const response = await auth.handler(new Request(url, { headers: event.req.headers }));
  return response.status < 400
    ? response
    : signInFailed(new Error(`Better Auth answered the callback with ${response.status}`));
});
