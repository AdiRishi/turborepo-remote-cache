import * as v from 'valibot';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * Where `turbo login` waits for its key: a port on the computer it runs on. Anywhere else would send the key to
 * whoever made the link.
 */
export const TurboCallback = v.pipe(
  v.string(),
  v.url(),
  v.transform((address) => new URL(address)),
  v.check(
    ({ protocol, hostname, username, password }) =>
      protocol === 'http:' && LOOPBACK.has(hostname) && username === '' && password === '',
  ),
);

/** Hands `turbo` its key. Versions before 2.9 send no state. */
export const callbackWith = (callback: URL, key: string, state: string | undefined) => {
  const url = new URL(callback);
  url.searchParams.set('token', key);
  if (state !== undefined) {
    url.searchParams.set('state', state);
  }
  return url.href;
};

/** A first guess at a name for this computer's key. */
export const computerName = (userAgent: string) => {
  if (/Mac OS X|Macintosh/u.test(userAgent)) {
    return 'Mac';
  }
  return /Windows/u.test(userAgent) ? 'Windows PC' : 'computer';
};
