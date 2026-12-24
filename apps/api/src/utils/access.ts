import type { H3Event } from 'nitro';

import { createHash, timingSafeEqual } from 'node:crypto';

import { readTokens } from './config';
import { eventEnv } from './env';

/** What a bearer token allows: `full` covers every request, and `read` can't store artifacts or run cleanup. */
type Access = 'full' | 'read';

declare module 'nitro/h3' {
  interface H3EventContext {
    /** Set on every request to a protected route. */
    access?: Access;
  }
}

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** The access that the request's bearer token grants, or `undefined` when the server doesn't accept it. */
export const authenticate = (event: H3Event): Access | undefined => {
  const { TURBO_TOKEN, TURBO_READ_TOKEN } = readTokens(eventEnv(event));
  const token = /^Bearer\s+(?<token>\S+)$/iu.exec(event.req.headers.get('authorization') ?? '')
    ?.groups?.token;
  if (token === undefined) {
    return undefined;
  }
  // Hashing gives both sides the same length, which timingSafeEqual requires.
  const matches = (expected: string) => timingSafeEqual(sha256(token), sha256(expected));
  if (matches(TURBO_TOKEN)) {
    return 'full';
  }
  return TURBO_READ_TOKEN !== undefined && matches(TURBO_READ_TOKEN) ? 'read' : undefined;
};
