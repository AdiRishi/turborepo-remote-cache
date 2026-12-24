import { defineHandler } from 'nitro';

import { useCompanyAuth } from '../../../accounts/instances';
import { PROVIDER } from '../../../accounts/provider';
import { companyOf, leaveForProvider, readDestination, readForm } from '../../../accounts/request';

/** Sends the browser to the company's sign-in page. */
export default defineHandler(async (event) => {
  const { config, db } = companyOf(event);
  const destination = readDestination(config.origin, await readForm(event));
  return leaveForProvider(destination, async () => {
    const auth = await useCompanyAuth(config, db);
    return auth.api.signInSocial({
      body: { provider: PROVIDER, ...destination },
      headers: event.req.headers,
      returnHeaders: true,
    });
  });
});
