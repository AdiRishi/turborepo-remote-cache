import { defineHandler, HTTPError } from 'nitro';

import type { Access } from '../utils/access';

import { authenticate, mayCleanUp } from '../utils/access';

declare module 'nitro/h3' {
  interface H3EventContext {
    /** Set on every request to the cache. */
    access?: Access;
  }
}

const unauthorized = () =>
  new HTTPError({ status: 401, message: 'Missing or invalid bearer token' });

export default defineHandler(async (event) => {
  const { pathname } = event.url;
  if (pathname.startsWith('/internal/')) {
    const allowed = await mayCleanUp(event);
    if (allowed === undefined) {
      throw unauthorized();
    }
    if (!allowed) {
      throw new HTTPError({ status: 403, message: 'This token cannot use this endpoint' });
    }
    return;
  }
  if (!pathname.startsWith('/v8/')) {
    return;
  }
  const access = await authenticate(event);
  if (!access) {
    throw unauthorized();
  }
  event.context.access = access;
});
