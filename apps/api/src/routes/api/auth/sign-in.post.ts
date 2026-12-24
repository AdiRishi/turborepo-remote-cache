import { defineHandler } from 'nitro';

import { PROVIDER } from '../../../accounts/provider';
import { accountsOf, signInFailed } from '../../../accounts/request';
import { useAuth } from '../../../accounts/session';

/** Sends the browser to the company's sign-in page. */
export default defineHandler(async (event) => {
  const accounts = accountsOf(event);
  try {
    const auth = await useAuth(accounts);
    const { headers, response } = await auth.api.signInSocial({
      body: { provider: PROVIDER, callbackURL: accounts.config.origin },
      headers: event.req.headers,
      returnHeaders: true,
    });
    if (response.url === undefined) {
      throw new Error('The sign-in provider returned no address');
    }
    headers.set('location', response.url);
    return new Response(null, { status: 303, headers });
  } catch (error) {
    return signInFailed(error);
  }
});
