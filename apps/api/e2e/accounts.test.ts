import { afterAll, expect, test } from 'vitest';

import { openBrowser } from '../tests/support/browser';
import { startIdentityProvider } from '../tests/support/identity-provider';

const origin = process.env.E2E_ACCOUNTS_URL;
if (origin === undefined) {
  throw new Error('Set E2E_ACCOUNTS_URL to a server with accounts. `pnpm test:e2e` starts one.');
}

const provider = await startIdentityProvider(Number(process.env.E2E_PROVIDER_PORT));
afterAll(() => provider.close());

const newBrowser = () =>
  openBrowser(provider, { origin, transport: (path, init) => fetch(new URL(path, origin), init) });

test('the built server signs people in, and an admin decides what they can do', async () => {
  const id = crypto.randomUUID();
  const jane = { sub: id, email: `${id}@acme.com`, name: 'Jane Okafor' };
  const root = newBrowser();
  const browser = newBrowser();
  await root.signIn({ sub: 'root', email: 'root@acme.com', name: 'Root Admin' });

  expect((await browser.signIn(jane)).href).toBe(`${origin}/`);
  const viewer = await browser.viewer();
  expect(viewer?.organizations).toEqual([{ id: 'default', name: 'Default', role: 'reader' }]);
  expect((await browser.request('/stats')).status).toBe(200);
  const people = '/api/organizations/default/people';
  expect((await browser.request(people)).status).toBe(403);

  await root.write('PATCH', `${people}/${viewer?.id}`, { role: 'admin' });
  expect((await browser.request(people)).status).toBe(200);

  await root.write('PATCH', `/api/server/people/${viewer?.id}`, { blocked: true });
  expect(await browser.viewer()).toBeNull();
  expect((await browser.signIn(jane)).searchParams.get('error')).toBe('blocked');
});

test('requests that arrive together on a cold server all find their session', async () => {
  const browser = newBrowser();
  await browser.signIn({ sub: 'root', email: 'root@acme.com', name: 'Root Admin' });

  const viewers = await Promise.all(Array.from({ length: 12 }, () => browser.viewer()));
  expect(viewers.map((viewer) => viewer?.email)).toEqual(viewers.map(() => 'root@acme.com'));
});

test.each(['/stats', '/stats/', '//stats', '/%73tats'])(
  'stats stay private at %s',
  async (path) => {
    const response = await fetch(origin + path);
    expect(await response.text()).not.toContain('allTime');
  },
);

test.each(['/sign-in', '/people', '/activity', '/server'])(
  'the server opens the dashboard at %s',
  async (path) => {
    const response = await fetch(new URL(path, origin));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<title>Turborepo Remote Cache</title>');
  },
);
