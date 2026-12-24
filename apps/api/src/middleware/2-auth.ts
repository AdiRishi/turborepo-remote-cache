import { defineHandler, HTTPError } from 'nitro';

import { authenticate } from '../utils/access';

export default defineHandler((event) => {
  const { pathname } = event.url;
  const internal = pathname.startsWith('/internal/');
  if (!internal && !pathname.startsWith('/v8/')) {
    return;
  }
  const access = authenticate(event);
  if (access === undefined) {
    throw new HTTPError({ status: 401, message: 'Missing or invalid bearer token' });
  }
  if (internal && access !== 'full') {
    throw new HTTPError({ status: 403, message: 'A read-only token cannot use this endpoint' });
  }
  event.context.access = access;
});
