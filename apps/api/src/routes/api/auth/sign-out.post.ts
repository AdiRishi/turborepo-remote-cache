import { defineHandler } from 'nitro';

import { useAuth } from '../../../accounts/instances';
import { accountsOf } from '../../../accounts/request';

export default defineHandler(async (event) => {
  const auth = await useAuth(accountsOf(event));
  const { headers } = await auth.api.signOut({ headers: event.req.headers, returnHeaders: true });
  return new Response(null, { status: 204, headers });
});
