import type { H3Event } from 'nitro';

import { createHash, timingSafeEqual } from 'node:crypto';

import type { KeyAccess } from '../accounts/keys';

import { useAccounts } from '../accounts/accounts';
import { findKey, recordKeyUse } from '../accounts/keys';
import { readOptionalTokens, readTokens } from './config';
import { eventEnv } from './env';

/** What a request to the cache may do. */
export interface Access {
  /** Whether it can store artifacts. Everyone else's uploads are dropped. */
  writes: boolean;
  /** The organization whose cache it opens, once accounts are on. */
  organization?: string;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export const bearerToken = (event: H3Event) =>
  /^Bearer\s+(?<token>\S+)$/iu.exec(event.req.headers.get('authorization') ?? '')?.groups?.token;

// Hashing gives both sides the same length, which timingSafeEqual requires.
const matches = (token: string | undefined, expected: string | undefined) =>
  token !== undefined && expected !== undefined && timingSafeEqual(sha256(token), sha256(expected));

/** What the token allows on a server without accounts. Wrong settings are reported even without a token. */
const readTokenAccess = (event: H3Event, token: string | undefined) => {
  const { TURBO_TOKEN, TURBO_READ_TOKEN } = readTokens(eventEnv(event));
  if (matches(token, TURBO_TOKEN)) {
    return { writes: true, cleans: true };
  }
  return matches(token, TURBO_READ_TOKEN) ? { writes: false, cleans: false } : undefined;
};

/** What the token allows on a server with accounts, where every token is a key. */
const readKeyAccess = async (event: H3Event, token: string): Promise<KeyAccess | undefined> => {
  const accounts = await useAccounts(event);
  const access = accounts && (await findKey(accounts, token));
  if (accounts && access?.unrecorded) {
    event.waitUntil(
      Promise.resolve(recordKeyUse(accounts.db, access.id)).catch((error: unknown) => {
        console.error('[accounts] The use of a key was not recorded', error);
      }),
    );
  }
  return access;
};

/** The access that the request's bearer token grants, or `undefined` when the server doesn't accept it. */
export const authenticate = async (
  event: H3Event,
): Promise<(Access & { cleans: boolean }) | undefined> => {
  const token = bearerToken(event);
  if (await useAccounts(event)) {
    return token === undefined ? undefined : readKeyAccess(event, token);
  }
  return readTokenAccess(event, token);
};

/** Whether the request may run cleanup: with `CLEANUP_TOKEN`, which opens nothing else, or a token that can. */
export const mayCleanUp = async (event: H3Event) => {
  const token = bearerToken(event);
  if (token !== undefined && matches(token, readOptionalTokens(eventEnv(event)).CLEANUP_TOKEN)) {
    return true;
  }
  return (await authenticate(event))?.cleans;
};
