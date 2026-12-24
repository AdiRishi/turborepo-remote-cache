import { defineHandler } from 'nitro';

import { useCompanyAuth } from '../../../accounts/instances';
import { PROVIDER } from '../../../accounts/provider';
import { companyOf, leaveForProvider } from '../../../accounts/request';

/** Sends the browser to the company's sign-in page. */
export default defineHandler((event) => {
  const { config, db } = companyOf(event);
  return leaveForProvider(async () => {
    const auth = await useCompanyAuth(config, db);
    return auth.api.signInSocial({
      body: { provider: PROVIDER, callbackURL: config.origin },
      headers: event.req.headers,
      returnHeaders: true,
    });
  });
});
