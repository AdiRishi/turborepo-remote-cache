import type { ActivityEntry, Key, Person, Stats } from '@turborepo-remote-cache/dashboard/contract';

import { useDatabase } from 'nitro/database';
import { afterAll, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import { openBrowser, ORIGIN } from './support/browser';
import { clientFor, randomHash, READ_TOKEN, readUploadUrl, send, TOKEN } from './support/client';
import { startIdentityProvider } from './support/identity-provider';

vi.mock('../src/custom-adapter', () => import('./support/memory-storage'));

const provider = await startIdentityProvider();
afterAll(() => provider.close());

const DEFAULT = '/api/organizations/default';
const CLEANUP = '/internal/delete-expired-objects';
const DAY = 24 * 60 * 60 * 1000;

const signedIn = async (sub: string = crypto.randomUUID()) => {
  const browser = openBrowser(provider);
  await browser.signIn({ sub, email: `${sub}@acme.com`, name: sub });
  return browser;
};
type Browser = Awaited<ReturnType<typeof signedIn>>;

const idOf = async (browser: Browser) => (await browser.viewer())?.id;

const emailOf = async (browser: Browser) => String((await browser.viewer())?.account);

const createOrganization = async (root: Browser, name: string) => {
  const { id }: { id: string } = await (
    await root.write('POST', '/api/organizations', { name })
  ).json();
  return id;
};

const keyFrom = async (response: Response) => {
  expect(response.status).toBe(201);
  const { key }: { key: string } = await response.json();
  return key;
};

/** A key that belongs to an organization, as CI would use. */
const organizationKey = async (root: Browser, organization = 'default', role = 'writer') =>
  keyFrom(
    await root.write('POST', `/api/organizations/${organization}/keys`, {
      name: 'CI',
      role,
      days: null,
    }),
  );

/** A key that belongs to whoever is signed in. */
const ownKey = async (browser: Browser, role = 'writer', organization = 'default') =>
  keyFrom(
    await browser.write('POST', '/api/keys', { organization, name: 'Laptop', role, days: 30 }),
  );

const clean = (key: string) =>
  clientFor(send, key).authorized(CLEANUP, { method: 'POST', body: '{}' });

const statusWith = async (key: string) => {
  const response = await clientFor(send, key).authorized('/v8/artifacts/status');
  return response.ok ? response.json() : response.status;
};

const store = async (key: string, team: string, text = 'cached') => {
  const hash = randomHash();
  const response = await clientFor(send, key).uploadArtifact({
    hash,
    body: new TextEncoder().encode(text),
    search: `?${new URLSearchParams({ teamId: team }).toString()}`,
  });
  return { hash, response };
};

const read = async (key: string, team: string, hash: string) => {
  const search = new URLSearchParams({ teamId: team }).toString();
  const response = await clientFor(send, key).authorized(`/v8/artifacts/${hash}?${search}`);
  return response.ok ? response.text() : response.status;
};

const keysIn = async (browser: Browser, organization = 'default'): Promise<Key[]> =>
  (await browser.request(`/api/organizations/${organization}/keys`)).json();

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
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('the tokens from before accounts', () => {
  test('keep working as keys of the first organization', async () => {
    const { hash, response } = await store(TOKEN, 'team_before');
    expect(response.status).toBe(202);
    expect(await read(READ_TOKEN, 'team_before', hash)).toBe('cached');
    expect(await statusWith(READ_TOKEN)).toEqual({ status: 'enabled', readOnly: true });
    expect((await clean(TOKEN)).status).toBe(200);

    const keys = await keysIn(await signedIn('root'));
    expect(keys.find(({ name }) => name === 'TURBO_TOKEN')).toMatchObject({
      role: 'writer',
      cleanup: true,
      owner: null,
      expiresAt: null,
    });
    expect(keys.find(({ name }) => name === 'TURBO_READ_TOKEN')).toMatchObject({
      role: 'reader',
      cleanup: false,
    });
  });

  test('stay revoked while they are still in the settings, and cleanup gets a token of its own', async () => {
    const token = `old-${crypto.randomUUID()}`;
    vi.stubEnv('TURBO_TOKEN', token);
    expect(await statusWith(token)).toEqual({ status: 'enabled' });
    const root = await signedIn('root');
    const keys = await keysIn(root);
    const id = keys.find(({ hint }) => hint === token.slice(-4))?.id;
    expect((await root.write('DELETE', `${DEFAULT}/keys/${id}`)).status).toBe(204);

    // Another setting changed, so the server reads its tokens again, as it does after a deploy.
    const cleanup = `cleanup-${crypto.randomUUID()}`;
    vi.stubEnv('CLEANUP_TOKEN', cleanup);
    expect(await statusWith(token)).toBe(401);
    expect((await clean(token)).status).toBe(401);
    expect((await clean(cleanup)).status).toBe(200);
    expect(await statusWith(cleanup)).toBe(401);
  });

  test('follow the settings when a token changes places, but only while it is one of them', async () => {
    const token = `moved-${crypto.randomUUID()}`;
    vi.stubEnv('TURBO_TOKEN', token);
    expect(await statusWith(token)).toEqual({ status: 'enabled' });
    vi.stubEnv('TURBO_TOKEN', `new-${crypto.randomUUID()}`);
    vi.stubEnv('TURBO_READ_TOKEN', token);
    expect(await statusWith(token)).toEqual({ status: 'enabled', readOnly: true });
    expect((await clean(token)).status).toBe(403);

    const jane = await signedIn();
    const key = await ownKey(jane, 'reader');
    vi.stubEnv('TURBO_TOKEN', key);
    expect(await statusWith(key)).toEqual({ status: 'enabled', readOnly: true });
  });

  test('can be deleted from the settings once people have keys', async () => {
    const key = await organizationKey(await signedIn('root'));
    vi.stubEnv('TURBO_TOKEN', undefined);
    vi.stubEnv('TURBO_READ_TOKEN', undefined);
    expect(await statusWith(key)).toEqual({ status: 'enabled' });
  });
});

describe('a person’s key', () => {
  test('does what its owner can do now, whatever they could do when they made it', async () => {
    const root = await signedIn('root');
    const jane = await signedIn();
    const person = `${DEFAULT}/people/${await idOf(jane)}`;
    const writer = { organization: 'default', name: 'Laptop', role: 'writer', days: 30 };
    expect((await jane.write('POST', '/api/keys', writer)).status).toBe(403);

    await root.write('PATCH', person, { role: 'writer' });
    const key = await ownKey(jane);
    expect(await statusWith(key)).toEqual({ status: 'enabled' });

    await root.write('PATCH', person, { role: 'reader' });
    expect(await statusWith(key)).toEqual({ status: 'enabled', readOnly: true });
    const { hash, response } = await store(key, 'team_dropped');
    expect(response.status).toBe(202);
    expect(await read(TOKEN, 'team_dropped', hash)).toBe(404);
  });

  test('ends when they are removed, and stays ended when they are added back', async () => {
    const root = await signedIn('root');
    const jane = await signedIn();
    const [id, email] = [await idOf(jane), await emailOf(jane)];
    const key = await ownKey(jane, 'reader');
    expect(await statusWith(key)).toEqual({ status: 'enabled', readOnly: true });

    await root.write('DELETE', `${DEFAULT}/people/${id}`);
    expect(await statusWith(key)).toBe(401);
    await root.write('POST', `${DEFAULT}/people`, { email, role: 'writer' });
    expect(await statusWith(key)).toBe(401);
  });

  test('stops while they are blocked, or when their domain is no longer allowed', async () => {
    const root = await signedIn('root');
    const jane = await signedIn();
    const path = `/api/server/people/${await idOf(jane)}`;
    const key = await ownKey(jane, 'reader');
    await root.write('PATCH', path, { blocked: true });
    expect(await statusWith(key)).toBe(401);
    await root.write('PATCH', path, { blocked: false });
    expect(await statusWith(key)).toEqual({ status: 'enabled', readOnly: true });

    vi.stubEnv('ALLOWED_EMAIL_DOMAINS', 'acme.dev');
    expect(await statusWith(key)).toBe(401);
  });

  test('stops when the company gives its owner’s address to someone else', async () => {
    const jane = await signedIn();
    const key = await ownKey(jane, 'reader');
    const email = await emailOf(jane);
    await openBrowser(provider).signIn({ sub: crypto.randomUUID(), email, name: 'New Hire' });
    vi.stubEnv('ALLOWED_EMAIL_DOMAINS', undefined);
    expect(await statusWith(key)).toBe(401);
  });

  test('expires, and a server admin’s works in every organization', async () => {
    const root = await signedIn('root');
    const mobile = await createOrganization(root, 'Expiring');
    const key = await ownKey(root, 'writer', mobile);
    expect(await statusWith(key)).toEqual({ status: 'enabled' });

    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(Date.now() + 31 * DAY);
    expect(await statusWith(key)).toBe(401);
  });

  test('never runs cleanup', async () => {
    const root = await signedIn('root');
    for (const key of [await ownKey(root), await organizationKey(root)]) {
      expect((await clean(key)).status).toBe(403);
    }
  });
});

describe('managing keys', () => {
  test('people see and revoke their own, and admins everyone’s in their organization', async () => {
    const root = await signedIn('root');
    const mobile = await createOrganization(root, 'Managed');
    const [jane, mei] = [await signedIn(), await signedIn()];
    for (const [browser, role] of [
      [jane, 'reader'],
      [mei, 'admin'],
    ] as const) {
      const email = await emailOf(browser);
      await root.write('POST', `/api/organizations/${mobile}/people`, { email, role });
    }
    const key = await ownKey(jane, 'reader', mobile);
    const [own]: Key[] = await (await jane.request(`/api/keys?organization=${mobile}`)).json();
    expect(own).toMatchObject({ name: 'Laptop', role: 'reader', hint: key.slice(-4) });

    expect((await jane.request(`/api/organizations/${mobile}/keys`)).status).toBe(403);
    expect((await mei.write('DELETE', `/api/keys/${own?.id}`)).status).toBe(404);
    expect(await (await mei.request(`/api/keys?organization=${mobile}`)).json()).toEqual([]);
    expect((await mei.write('DELETE', `${DEFAULT}/keys/${own?.id}`)).status).toBe(403);
    expect((await root.write('DELETE', `${DEFAULT}/keys/${own?.id}`)).status).toBe(404);
    expect(await keysIn(mei, mobile)).toMatchObject([{ owner: { id: await idOf(jane) } }]);

    const path = `/api/organizations/${mobile}/keys/${own?.id}`;
    expect((await mei.write('DELETE', path)).status).toBe(204);
    expect(await statusWith(key)).toBe(401);
    expect(await keysIn(mei, mobile)).toEqual([]);
    const log: ActivityEntry[] = await (
      await mei.request(`/api/organizations/${mobile}/activity`)
    ).json();
    expect(log.map(({ change }) => change.kind)).toEqual(
      expect.arrayContaining(['key-created', 'key-revoked']),
    );
  });

  test('a stranger to an organization cannot make a key for it', async () => {
    const mobile = await createOrganization(await signedIn('root'), 'Closed');
    const jane = await signedIn();
    const body = { organization: mobile, name: 'x', role: 'reader', days: 30 };
    expect((await jane.write('POST', '/api/keys', body)).status).toBe(403);
    expect((await jane.request(`/api/keys?organization=${mobile}`)).status).toBe(403);
  });

  test('shows when a key was last used', async () => {
    const root = await signedIn('root');
    const mobile = await createOrganization(root, 'Used');
    const key = await organizationKey(root, mobile);
    expect(await keysIn(root, mobile)).toMatchObject([{ lastUsedAt: null }]);
    await statusWith(key);
    await expect
      .poll(async () => (await keysIn(root, mobile))[0]?.lastUsedAt)
      .toBeGreaterThan(Date.now() - DAY);
  });

  test('keeps no key in the database', async () => {
    const key = await organizationKey(await signedIn('root'));
    const { rows } = await useDatabase().sql`SELECT * FROM keys`;
    expect(JSON.stringify(rows)).toContain(key.slice(-4));
    expect(JSON.stringify(rows)).not.toContain(key.slice(4, -4));
    expect(JSON.stringify(rows)).not.toContain(TOKEN);
  });
});

describe('organizations', () => {
  test('cannot read or replace each other’s artifacts, even with the same team and hash', async () => {
    const root = await signedIn('root');
    const mobile = await createOrganization(root, 'Mobile');
    const [ours, theirs] = [await organizationKey(root), await organizationKey(root, mobile)];
    const { hash, response } = await store(theirs, 'web', 'mobile');
    expect((await readUploadUrl(response)).searchParams.get('teamId')).toBe('web');

    expect(await read(theirs, 'web', hash)).toBe('mobile');
    expect(await read(ours, 'web', hash)).toBe(404);
  });

  test.each([
    ['another organization’s name', (id: string) => `@${id}/web`],
    // MinIO drops slashes from the start of a key.
    ['its name after slashes', (id: string) => `//@${id}/web`],
    // A Windows disk takes a backslash for a slash, and `C:web` for `web`.
    ['its name on a disk', (id: string) => `C:@${id}/web`],
    ['its path from the root', (id: string) => `/var/lib/turborepo-cache/@${id}/web`],
    ['its path from a disk’s root', (id: string) => `C:\\cache\\@${id}\\web`],
    ['a path that climbs on a disk', (id: string) => `C:../cache/@${id}/web`],
    ['its name with backslashes', (id: string) => `@${id}\\web`],
    ['only its first part', (id: string) => `@${id}`],
    ['a path that climbs out', (id: string) => `../@${id}/web`],
    ['a path that climbs out with backslashes', (id: string) => `..\\@${id}\\web`],
  ])('refuse a team called %s', async (_case, spell) => {
    const root = await signedIn('root');
    const [mobile, other] = [
      await createOrganization(root, 'Target'),
      await createOrganization(root, 'Other'),
    ];
    const { hash } = await store(await organizationKey(root, mobile), 'web', 'secret');
    for (const key of [await organizationKey(root), await organizationKey(root, other)]) {
      expect(await read(key, spell(mobile), hash)).toBe(400);
      expect((await store(key, spell(mobile))).response.status).toBe(400);
    }
  });

  test('count their own stats, which only their members see', async () => {
    const root = await signedIn('root');
    const mobile = await createOrganization(root, 'Counted');
    const [ours, theirs] = [await organizationKey(root), await organizationKey(root, mobile)];
    await store(ours, 'team_ours');
    await store(theirs, 'team_theirs');
    const statsOf = async (organization: string): Promise<Stats> =>
      (await root.request(`/stats?range=24h&org=${organization}`)).json();
    const teamsOf = async (organization: string) =>
      (await statsOf(organization)).teams.map(({ team }) => team);
    await expect.poll(() => teamsOf(mobile)).toEqual(['team_theirs']);
    await expect.poll(() => teamsOf('default')).toContain('team_ours');

    await clean(TOKEN);
    expect((await statsOf(mobile)).storage.latest?.artifacts).toBe(1);
    const teams = await teamsOf('default');
    expect(teams.some((team) => team.includes('theirs'))).toBe(false);

    const outsider = await signedIn();
    expect((await outsider.request(`/stats?org=${mobile}`)).status).toBe(403);
  });
});

test('a server without accounts takes its tokens, and no keys', async () => {
  const root = await signedIn('root');
  const people: Person[] = await (await root.request(`${DEFAULT}/people`)).json();
  expect(people.length).toBeGreaterThan(0);
  const key = await organizationKey(root);
  vi.stubEnv('OIDC_ISSUER', undefined);
  vi.stubEnv('CLEANUP_TOKEN', 'cleanup-only');

  expect(await statusWith(TOKEN)).toEqual({ status: 'enabled' });
  expect(await statusWith(key)).toBe(401);
  expect((await clean('cleanup-only')).status).toBe(200);
  expect(await statusWith('cleanup-only')).toBe(401);
  // Any name was allowed before accounts, and still is.
  const team = `@${crypto.randomUUID()}/web`;
  const { hash } = await store(TOKEN, team);
  expect(await read(TOKEN, team, hash)).toBe('cached');
});
