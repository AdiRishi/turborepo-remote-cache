import { defineHandler } from 'nitro';

import { accountsOf } from '../../../accounts/request';
import { useAuth } from '../../../accounts/session';

export default defineHandler(async (event) => {
  const auth = await useAuth(accountsOf(event));
  const { headers } = await auth.api.signOut({ headers: event.req.headers, returnHeaders: true });
  return new Response(null, { status: 204, headers });
});
