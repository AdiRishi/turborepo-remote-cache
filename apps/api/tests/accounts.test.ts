import type {
  ActivityEntry,
  Person,
  ServerOverview,
} from '@turborepo-remote-cache/dashboard/contract';

import { useDatabase } from 'nitro/database';
import { setTimeout } from 'node:timers/promises';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { openBrowser, ORIGIN } from './support/browser';
import { authorized, randomHash, readError, send } from './support/client';
import { startIdentityProvider } from './support/identity-provider';

vi.mock('../src/custom-adapter', () => import('./support/memory-storage'));

const provider = await startIdentityProvider();
afterAll(() => provider.close());

const ACCOUNTS = {
  OIDC_ISSUER: provider.issuer,
  OIDC_CLIENT_ID: 'cache',
  OIDC_CLIENT_SECRET: 'client-secret',
  OIDC_NAME: 'Okta',
  AUTH_SECRET: 'jG7wq2LhX9sVb4nTzR6mKp8dYc3fUa5e',
  SERVER_URL: ORIGIN,
  ADMIN_EMAILS: 'root@acme.com',
  ALLOWED_EMAIL_DOMAINS: 'acme.com, acme.dev',
};

const ROOT = { sub: 'root', email: 'root@acme.com', name: 'Root Admin' };
const PEOPLE = '/api/organizations/default/people';

// The database lasts for the whole file, so every test brings its own people.
const someone = (name = 'Jane Okafor') => {
  const sub = crypto.randomUUID();
  return { sub, email: `${sub}@acme.com`, name };
};

const signedIn = async (identity: Parameters<ReturnType<typeof openBrowser>['signIn']>[0]) => {
  const browser = openBrowser(provider);
  expect((await browser.signIn(identity)).href).toBe(`${ORIGIN}/`);
  return browser;
};

const idOf = async (browser: Awaited<ReturnType<typeof signedIn>>) => (await browser.viewer())?.id;

const rolesOf = async (browser: Awaited<ReturnType<typeof signedIn>>) =>
  (await browser.viewer())?.organizations.map(({ name, role }) => [name, role]);

const createOrganization = async (root: Awaited<ReturnType<typeof signedIn>>, name: string) => {
  const created = await root.write('POST', '/api/organizations', { name });
  expect(created.status).toBe(201);
  const { id }: { id: string } = await created.json();
  return `/api/organizations/${id}`;
};

beforeEach(() => {
  for (const [name, value] of Object.entries(ACCOUNTS)) {
    vi.stubEnv(name, value);
  }
  // Better Auth logs every sign-in it refuses.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('without a sign-in provider', () => {
  test('the server has no accounts, and its stats stay public', async () => {
    vi.stubEnv('OIDC_ISSUER', undefined);

    expect(await (await send('/api/session')).json()).toEqual({ accounts: false });
    expect((await send('/api/server')).status).toBe(404);
    expect((await send('/api/auth/sign-in', { method: 'POST' })).status).toBe(404);
    expect((await send('/stats')).status).toBe(200);
  });
});

describe('signing in', () => {
  test('the page can name the provider before anyone signs in', async () => {
    expect(await (await send('/api/session')).json()).toEqual({
      accounts: true,
      provider: 'Okta',
      viewer: null,
    });
  });

  test('a new person becomes a reader of the first organization', async () => {
    const jane = someone();
    const browser = await signedIn(jane);

    expect(await browser.viewer()).toMatchObject({
      name: 'Jane Okafor',
      email: jane.email,
      serverAdmin: false,
      organizations: [{ id: 'default', role: 'reader' }],
    });
  });

  test('signing in again is the same person, and signing out ends the session', async () => {
    const jane = someone();
    const laptop = await signedIn(jane);
    const phone = await signedIn(jane);
    expect(await idOf(phone)).toBe(await idOf(laptop));

    expect((await laptop.write('POST', '/api/auth/sign-out')).status).toBe(204);
    expect(await laptop.viewer()).toBeNull();
    expect(await phone.viewer()).not.toBeNull();
  });

  test.each([
    ['an address outside the allowed domains', { email: 'sam@gmail.com' }, 'domain_not_allowed'],
    ['a lookalike domain', { email: 'sam@notacme.com' }, 'domain_not_allowed'],
    [
      'an address the provider has not verified',
      { email: 'root@acme.com', email_verified: false },
      'email_not_verified',
    ],
  ])('refuses %s, and says why', async (_case, identity, error) => {
    const browser = openBrowser(provider);
    const end = await browser.signIn({ sub: crypto.randomUUID(), name: 'Sam', ...identity });

    expect(end.pathname).toBe('/sign-in');
    expect(end.searchParams.get('error')).toBe(error);
    expect(end.searchParams.get('error_description')).toBe(identity.email);
    expect(await browser.viewer()).toBeNull();
  });

  test('refuses someone whose domain was allowed when they joined', async () => {
    const jane = someone();
    await signedIn(jane);
    vi.stubEnv('ALLOWED_EMAIL_DOMAINS', 'acme.dev');

    const end = await openBrowser(provider).signIn(jane);
    expect(end.searchParams.get('error')).toBe('domain_not_allowed');
  });
});

describe('sign-ins that go wrong', () => {
  test('a first sign-in that stops before the membership is stored is completed by the next', async () => {
    const jane = someone();
    const db = useDatabase();
    await db.sql`ALTER TABLE members RENAME TO members_away`;
    const failed = await openBrowser(provider).signIn(jane);
    await db.sql`ALTER TABLE members_away RENAME TO members`;
    expect(failed.href).toBe(`${ORIGIN}/sign-in?error=failed`);

    expect(await rolesOf(await signedIn(jane))).toEqual([[expect.any(String), 'reader']]);
  });

  test('a provider that is down sends the browser back to the sign-in page', async () => {
    vi.stubEnv('OIDC_ISSUER', 'http://127.0.0.1:9');
    const start = await openBrowser(provider).write('POST', '/api/auth/sign-in');

    expect(start.status).toBe(303);
    expect(start.headers.get('location')).toBe('/sign-in?error=failed');
  });
});

describe('what a session can reach', () => {
  test('stats need a member of the organization they belong to', async () => {
    expect((await send('/stats')).status).toBe(401);
    expect((await (await signedIn(someone())).request('/stats')).status).toBe(200);

    const root = await signedIn(ROOT);
    const mobile = await createOrganization(root, 'Stats Elsewhere');
    const kofi = someone('Kofi Mensah');
    await root.write('POST', `${mobile}/people`, { email: kofi.email, role: 'admin' });
    expect((await (await signedIn(kofi)).request('/stats')).status).toBe(403);
  });

  test.each(['/stats/', '//stats', '/%73tats', '/stats?range=7d', '/./stats', '/api/../stats'])(
    'stats stay private at %s',
    async (path) => {
      const response = await send(path);
      expect(response.status).not.toBe(200);
      expect(await response.text()).not.toContain('allTime');
    },
  );

  test('the cookie does not open the cache or cleanup', async () => {
    const root = await signedIn(ROOT);

    expect((await root.request(`/v8/artifacts/${randomHash()}`)).status).toBe(401);
    expect((await root.write('PUT', `/v8/artifacts/${randomHash()}`)).status).toBe(401);
    expect((await root.write('POST', '/internal/delete-expired-objects', {})).status).toBe(401);
    // And a cache token doesn't open the dashboard's API.
    expect((await authorized('/api/server')).status).toBe(401);
  });

  test('readers, writers and people elsewhere cannot use an organization’s admin pages', async () => {
    const root = await signedIn(ROOT);
    const reader = await signedIn(someone());
    const writer = await signedIn(someone());
    await root.write('PATCH', `${PEOPLE}/${await idOf(writer)}`, { role: 'writer' });
    const data = await createOrganization(root, 'Data Platform');
    const other = someone();
    await root.write('POST', `${data}/people`, { email: other.email, role: 'admin' });
    const otherAdmin = await signedIn(other);
    const target = await idOf(reader);

    for (const browser of [reader, writer, otherAdmin]) {
      const refused = [
        await browser.request(PEOPLE),
        await browser.request('/api/organizations/default/activity'),
        await browser.write('PATCH', '/api/organizations/default', { name: 'Mine' }),
        await browser.write('POST', PEOPLE, { email: 'x@acme.com', role: 'admin' }),
        await browser.write('PATCH', `${PEOPLE}/${target}`, { role: 'admin' }),
        await browser.write('DELETE', `${PEOPLE}/${target}`),
        await browser.request('/api/server'),
        await browser.write('POST', '/api/organizations', { name: 'Mine' }),
        await browser.write('PATCH', `/api/server/people/${target}`, { blocked: true }),
      ];
      expect(refused.map(({ status }) => status)).toEqual(refused.map(() => 403));
    }
    expect((await otherAdmin.request(`${data}/people`)).status).toBe(200);
    expect(await rolesOf(reader)).toEqual([[expect.any(String), 'reader']]);
  });

  test.each([
    ['another site', 'https://evil.example'],
    ['no origin', null],
  ])('refuses a change from %s, even with an admin’s cookie', async (_case, origin) => {
    const root = await signedIn(ROOT);
    const jane = await signedIn(someone());

    const change = { role: 'admin' };
    const response = await root.write('PATCH', `${PEOPLE}/${await idOf(jane)}`, change, origin);

    expect(response.status).toBe(403);
    expect(await rolesOf(jane)).toEqual([[expect.any(String), 'reader']]);
  });
});

describe('managing people', () => {
  test('someone added by email gets that role when they first sign in, and joins nothing else', async () => {
    const root = await signedIn(ROOT);
    const mobile = await createOrganization(root, 'Acme Mobile');
    const kofi = someone('Kofi Mensah');

    const invited = { email: kofi.email.toUpperCase(), role: 'writer' };
    expect((await root.write('POST', `${mobile}/people`, invited)).status).toBe(204);
    expect((await root.write('POST', `${mobile}/people`, invited)).status).toBe(409);

    const browser = await signedIn(kofi);
    expect(await browser.viewer()).toMatchObject({ name: 'Kofi Mensah' });
    expect(await rolesOf(browser)).toEqual([['Acme Mobile', 'writer']]);
    const people = async (): Promise<Person[]> => (await root.request(`${mobile}/people`)).json();
    expect(await people()).toMatchObject([{ name: 'Kofi Mensah', signedIn: true }]);
  });

  test('only accepts addresses that could sign in', async () => {
    const root = await signedIn(ROOT);
    const response = await root.write('POST', PEOPLE, { email: 'sam@gmail.com', role: 'reader' });
    expect(response.status).toBe(400);
    expect((await readError(response)).message).toContain('acme.com, acme.dev');
  });

  test('a new role applies to the session the person already has', async () => {
    const root = await signedIn(ROOT);
    const jane = await signedIn(someone());
    expect((await jane.request(PEOPLE)).status).toBe(403);

    await root.write('PATCH', `${PEOPLE}/${await idOf(jane)}`, { role: 'admin' });

    expect((await jane.request(PEOPLE)).status).toBe(200);
  });

  test('someone who is removed stays removed when they sign in again', async () => {
    const root = await signedIn(ROOT);
    const identity = someone();
    const jane = await signedIn(identity);

    await root.write('DELETE', `${PEOPLE}/${await idOf(jane)}`);

    expect(await rolesOf(jane)).toEqual([]);
    expect(await rolesOf(await signedIn(identity))).toEqual([]);
  });

  test('admins cannot change their own access, or a server admin’s', async () => {
    const root = await signedIn(ROOT);
    const jane = await signedIn(someone());
    await root.write('PATCH', `${PEOPLE}/${await idOf(jane)}`, { role: 'admin' });

    for (const [browser, target] of [
      [jane, jane],
      [jane, root],
    ] as const) {
      const path = `${PEOPLE}/${await idOf(target)}`;
      expect((await browser.write('PATCH', path, { role: 'reader' })).status).toBe(400);
      expect((await browser.write('DELETE', path)).status).toBe(400);
    }
    const people: Person[] = await (await jane.request(PEOPLE)).json();
    expect(people.find(({ email }) => email === ROOT.email)).toMatchObject({
      role: 'admin',
      serverAdmin: true,
    });
  });

  test('blocking someone ends their session and refuses them until they are unblocked', async () => {
    const root = await signedIn(ROOT);
    const identity = someone();
    const jane = await signedIn(identity);
    const path = `/api/server/people/${await idOf(jane)}`;

    expect((await root.write('PATCH', path, { blocked: true })).status).toBe(204);
    expect(await jane.viewer()).toBeNull();
    const refused = await openBrowser(provider).signIn(identity);
    expect(refused.searchParams.get('error')).toBe('blocked');

    await root.write('PATCH', path, { blocked: false });
    expect(await rolesOf(await signedIn(identity))).toEqual([[expect.any(String), 'reader']]);
  });

  test('a new address at the company keeps the person, and keeps them blocked', async () => {
    const root = await signedIn(ROOT);
    const jane = someone();
    const before = await idOf(await signedIn(jane));
    const renamed = { ...jane, email: `${crypto.randomUUID()}@acme.com` };
    expect(await (await signedIn(renamed)).viewer()).toMatchObject({
      id: before,
      email: renamed.email,
    });

    // Someone who is given the old address is a different person.
    const newcomer = await signedIn({ ...jane, sub: crypto.randomUUID() });
    expect(await idOf(newcomer)).not.toBe(before);

    await root.write('PATCH', `/api/server/people/${before}`, { blocked: true });
    const renamedAgain = { ...jane, email: `${crypto.randomUUID()}@acme.com` };
    const refused = await openBrowser(provider).signIn(renamedAgain);
    expect(refused.searchParams.get('error')).toBe('blocked');
  });

  test('a server admin cannot be added, so no role outlives their place in ADMIN_EMAILS', async () => {
    const root = await signedIn(ROOT);
    const mobile = await createOrganization(root, 'Without Root');
    const response = await root.write('POST', `${mobile}/people`, {
      email: ROOT.email,
      role: 'admin',
    });
    expect(response.status).toBe(409);
    expect(await (await root.request(`${mobile}/people`)).json()).toEqual([]);
  });

  test('a server admin cannot be blocked', async () => {
    const root = await signedIn(ROOT);
    const response = await root.write('PATCH', `/api/server/people/${await idOf(root)}`, {
      blocked: true,
    });
    expect(response.status).toBe(400);
    expect(await root.viewer()).not.toBeNull();
  });
});

test('an organization’s log says who changed what, newest first', async () => {
  const root = await signedIn(ROOT);
  const research = await createOrganization(root, 'Research');
  const mei = someone('Mei Tanaka');
  await setTimeout(2);
  await root.write('POST', `${research}/people`, { email: mei.email, role: 'reader' });
  const browser = await signedIn(mei);
  const id = await idOf(browser);
  // Entries are ordered by the millisecond they happened in.
  const changes = [
    () => root.write('PATCH', `${research}/people/${id}`, { role: 'writer' }),
    () => root.write('PATCH', research, { name: 'Acme Research' }),
    () => root.write('PATCH', `/api/server/people/${id}`, { blocked: true }),
    () => root.write('DELETE', `${research}/people/${id}`),
  ];
  for (const change of changes) {
    await setTimeout(2);
    await change();
  }

  const entries: ActivityEntry[] = await (await root.request(`${research}/activity`)).json();
  expect(entries.map(({ actor }) => actor)).toEqual(entries.map(() => 'Root Admin'));
  expect(entries.map(({ change }) => change)).toEqual([
    { kind: 'person-removed', subject: 'Mei Tanaka' },
    { kind: 'person-blocked', subject: 'Mei Tanaka' },
    { kind: 'organization-renamed', subject: 'Research', name: 'Acme Research' },
    { kind: 'person-role-changed', subject: 'Mei Tanaka', role: 'writer' },
    { kind: 'person-added', subject: mei.email, role: 'reader' },
    { kind: 'organization-created', subject: 'Research' },
  ]);
});

test('server admins see every organization, person and sign-in setting', async () => {
  const root = await signedIn(ROOT);
  const jane = someone();
  await signedIn(jane);

  const overview: ServerOverview = await (await root.request('/api/server')).json();
  expect(overview.organizations[0]).toMatchObject({ id: 'default' });
  expect(overview.people.find(({ email }) => email === jane.email)).toMatchObject({
    name: 'Jane Okafor',
    organizations: [overview.organizations[0]?.name],
    serverAdmin: false,
    blocked: false,
  });
  expect(overview.signIn).toEqual({
    provider: 'Okta',
    issuer: provider.issuer,
    domains: ['acme.com', 'acme.dev'],
    admins: ['root@acme.com'],
  });
  expect(JSON.stringify(overview)).not.toContain('client-secret');
});
