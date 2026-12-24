import { afterAll, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import { openBrowser, openTab, ORIGIN } from './support/browser';
import { clientFor, send, TOKEN } from './support/client';
import { startIdentityProvider } from './support/identity-provider';

vi.mock('../src/custom-adapter', () => import('./support/memory-storage'));

const provider = await startIdentityProvider();
afterAll(() => provider.close());

const signedIn = async (sub: string = crypto.randomUUID()) => {
  const browser = openBrowser(provider);
  await browser.signIn({ sub, email: `${sub}@acme.com`, name: `Name of ${sub}` });
  return browser;
};

const createKey = async (
  browser: Awaited<ReturnType<typeof signedIn>>,
  path: string,
  body: object,
) => {
  const response = await browser.write('POST', path, { name: 'Mac', role: 'reader', ...body });
  const { key }: { key: string } = await response.json();
  return key;
};

const ownKey = (browser: Awaited<ReturnType<typeof signedIn>>) =>
  createKey(browser, '/api/keys', { organization: 'default', days: 30 });

const ask = (key: string, path: string, init?: RequestInit) =>
  clientFor(send, key).authorized(path, init);

/** When `turbo` thinks a login ends. It starts a new one when that has passed. */
const endOf = async (key: string) => {
  const response = await ask(key, '/v5/user/tokens/current');
  expect(response.status).toBe(200);
  const { token }: { token: { scopes: { expiresAt?: number }[]; activeAt: number } } =
    await response.json();
  expect(token.activeAt).toBeLessThanOrEqual(Date.now());
  return token.scopes[0]?.expiresAt;
};

beforeEach(() => {
  vi.unstubAllEnvs();
  const settings = {
    OIDC_ISSUER: provider.issuer,
    OIDC_CLIENT_ID: 'cache',
    OIDC_CLIENT_SECRET: 'client-secret',
    AUTH_SECRET: 'jG7wq2LhX9sVb4nTzR6mKp8dYc3fUa5e',
    SERVER_URL: ORIGIN,
    ADMIN_EMAILS: 'root@acme.com',
    ALLOWED_EMAIL_DOMAINS: 'acme.com',
  };
  for (const [name, value] of Object.entries(settings)) {
    vi.stubEnv(name, value);
  }
});

describe('the login that turbo has', () => {
  test('is kept while its key works, and names who it belongs to', async () => {
    const key = await ownKey(await signedIn('jane'));
    expect(await endOf(key)).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);
    const user = await ask(key, '/v2/user');
    expect(user.headers.get('cache-control')).toBe('no-store');
    expect(await user.json()).toMatchObject({
      user: { name: 'Name of jane', username: 'Name of jane', email: 'jane@acme.com' },
    });
  });

  test('has ended when its key expired, was revoked, or never existed, so turbo asks for a new one', async () => {
    const jane = await signedIn();
    const key = await ownKey(jane);
    const [{ id } = { id: '' }]: { id: string }[] = await (
      await jane.request('/api/keys?organization=default')
    ).json();
    await jane.write('DELETE', `/api/keys/${id}`);
    for (const ended of [key, 'trc_never']) {
      expect(await endOf(ended)).toBeLessThan(Date.now());
      expect((await ask(ended, '/v2/user')).status).toBe(401);
    }

    const next = await ownKey(jane);
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000);
    expect(await endOf(next)).toBeLessThan(Date.now());
  });

  test('is revoked by turbo logout, unless other machines share the key', async () => {
    const own = await ownKey(await signedIn());
    const path = '/v3/user/tokens/current';
    expect((await ask(own, path, { method: 'DELETE' })).status).toBe(200);
    expect(await endOf(own)).toBeLessThan(Date.now());

    const root = await signedIn('root');
    const shared = await createKey(root, '/api/organizations/default/keys', { days: null });
    const refused = await ask(shared, path, { method: 'DELETE' });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: 'forbidden' } });
    expect(await endOf(shared)).toBeUndefined();
    expect(await (await ask(shared, '/v2/user')).json()).toMatchObject({
      user: { name: 'Default' },
    });
  });

  test('is revoked for good, even while its person is blocked', async () => {
    const root = await signedIn('root');
    const jane = await signedIn();
    const key = await ownKey(jane);
    const path = `/api/server/people/${(await jane.viewer())?.id}`;
    await root.write('PATCH', path, { blocked: true });
    const logout = await ask(key, '/v3/user/tokens/current', { method: 'DELETE' });
    expect(logout.status).toBe(200);
    await root.write('PATCH', path, { blocked: false });
    expect(await endOf(key)).toBeLessThan(Date.now());
  });

  test('goes on after a sign-in with the wrong account', async () => {
    const page = '/turborepo/token?redirect_uri=http%3A%2F%2F127.0.0.1%3A9789&state=abc';
    const browser = openBrowser(provider);
    const wrong = { sub: 'own', email: 'jane@gmail.com', name: 'Jane' };
    const refused = await browser.signIn(wrong, page);
    expect(refused.pathname).toBe('/sign-in');
    expect(refused.searchParams.get('error')).toBe('domain_not_allowed');
    expect(refused.searchParams.get('next')).toBe(page);

    const right = { sub: 'work', email: 'jane.work@acme.com', name: 'Jane' };
    const end = await browser.signIn(right, String(refused.searchParams.get('next')));
    expect(end.href).toBe(ORIGIN + page);
  });

  test('goes on after a sign-in that could not start', async () => {
    vi.stubEnv('OIDC_ISSUER', 'http://127.0.0.1:1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const page = '/turborepo/token?redirect_uri=http%3A%2F%2F127.0.0.1%3A9789&state=abc';
    const response = await openTab().request('/api/auth/sign-in', {
      method: 'POST',
      headers: { origin: ORIGIN },
      body: new URLSearchParams({ next: page }),
    });
    const { searchParams } = new URL(String(response.headers.get('location')), ORIGIN);
    expect(Object.fromEntries(searchParams)).toEqual({ error: 'failed', next: page });
  });

  test('does not exist on a server without accounts', async () => {
    vi.stubEnv('OIDC_ISSUER', undefined);
    expect((await ask(TOKEN, '/v5/user/tokens/current')).status).toBe(404);
    expect((await ask(TOKEN, '/v2/user')).status).toBe(404);
    const logout = await ask(TOKEN, '/v3/user/tokens/current', { method: 'DELETE' });
    expect(logout.status).toBe(404);
  });
});

const APPROVAL = '/turborepo/token?redirect_uri=http%3A%2F%2F127.0.0.1%3A9789&state=x';

test.each([
  ['the approval page', APPROVAL, ORIGIN + APPROVAL],
  ['another page of the dashboard', '/people', ORIGIN],
  ['another site', 'https://evil.example/turborepo/token', ORIGIN],
  ['another site without a scheme', '//evil.example/turborepo/token', ORIGIN],
])('a sign-in that asks to end at %s', async (_case, next, destination) => {
  const tab = openTab();
  provider.signsInAs({ sub: 'jane', email: 'jane@acme.com', name: 'Jane' });
  const start = await tab.request('/api/auth/sign-in', {
    method: 'POST',
    body: new URLSearchParams({ next }),
    headers: { origin: ORIGIN },
  });
  const authorize = await fetch(String(start.headers.get('location')), { redirect: 'manual' });
  const callback = new URL(String(authorize.headers.get('location')));
  const end = await tab.request(callback.pathname + callback.search);
  expect(end.headers.get('location')).toBe(destination);
});
