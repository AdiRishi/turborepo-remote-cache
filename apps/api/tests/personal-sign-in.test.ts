import type {
  ActivityEntry,
  Passkey,
  PendingInvitation,
  Person,
  Role,
  ServerOverview,
} from '@turborepo-remote-cache/dashboard/contract';

import { useDatabase } from 'nitro/database';
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import { openAuthenticator } from './support/authenticator';
import { openBrowser, openTab, ORIGIN } from './support/browser';
import { readError, send } from './support/client';
import { stubGitHub } from './support/github';
import { startIdentityProvider } from './support/identity-provider';
import { openDevice } from './support/personal';

vi.mock('../src/custom-adapter', () => import('./support/memory-storage'));

const github = stubGitHub();
const DEFAULT = '/api/organizations/default';

const newCode = () => randomBytes(12).toString('hex');

/** Sets a new setup code, as an operator would, and becomes a server admin with it. */
const setUp = async (name = 'Adi') => {
  const ticket = newCode();
  vi.stubEnv('SETUP_CODE', ticket);
  const device = openDevice();
  expect((await device.createPasskey({ ticket, name })).status).toBe(200);
  return device;
};

type Device = Awaited<ReturnType<typeof setUp>>;

const invite = async (
  admin: Device,
  role: Role = 'writer',
  organization = DEFAULT,
  name = 'Sam',
) => {
  const response = await admin.write('POST', `${organization}/invitations`, { name, role });
  expect(response.status).toBe(201);
  const { link }: { link: string } = await response.json();
  const url = new URL(link);
  expect(url.origin + url.pathname).toBe(`${ORIGIN}/join`);
  return url.hash.slice(1);
};

/** Someone who joined with an invitation and a passkey. */
const join = async (admin: Device, role?: Role, organization?: string) => {
  const device = openDevice();
  const ticket = await invite(admin, role, organization);
  expect((await device.createPasskey({ ticket, name: 'Sam' })).status).toBe(200);
  return device;
};

const rolesOf = async (device: Device) =>
  (await device.viewer())?.organizations.map(({ name, role }) => [name, role]);

const passkeysOf = async (device: Device): Promise<Passkey[]> =>
  (await device.request('/api/passkeys')).json();

const createOrganization = async (admin: Device, name: string) => {
  const { id }: { id: string } = await (
    await admin.write('POST', '/api/organizations', { name })
  ).json();
  return `/api/organizations/${id}`;
};

let nextAccount = 1000;
const someone = (login = `user-${nextAccount}`) => {
  nextAccount += 1;
  return { id: nextAccount, login };
};

beforeEach(() => {
  vi.unstubAllEnvs();
  const settings = {
    PERSONAL_SIGN_IN: 'github, passkey',
    GITHUB_CLIENT_ID: 'cache',
    GITHUB_CLIENT_SECRET: 'client-secret',
    AUTH_SECRET: 'jG7wq2LhX9sVb4nTzR6mKp8dYc3fUa5e',
    SERVER_URL: ORIGIN,
  };
  for (const [name, value] of Object.entries(settings)) {
    vi.stubEnv(name, value);
  }
  // Better Auth logs every sign-in it refuses.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('setting up a server', () => {
  test('whoever has the setup code becomes its admin, once', async () => {
    const owner = await setUp();
    expect(await owner.viewer()).toMatchObject({
      name: 'Adi',
      account: 'Passkey',
      serverAdmin: true,
    });
    expect((await owner.request('/stats')).status).toBe(200);

    const used = { ticket: String(process.env.SETUP_CODE), name: 'Mallory' };
    expect((await openDevice().createPasskey(used)).status).toBe(404);
    expect(await openDevice().describe(used.ticket)).toBeUndefined();
    const session = await (await send('/api/session')).json();
    expect(session).toMatchObject({ signIn: { kind: 'personal', setup: false } });
  });

  test('a new code gets the owner back in, and they can block their lost account', async () => {
    const lost = await setUp();
    const lostId = (await lost.viewer())?.id;
    const owner = await setUp('Adi again');

    const path = `/api/server/people/${lostId}`;
    expect((await owner.write('PATCH', path, { blocked: true })).status).toBe(204);
    expect(await lost.viewer()).toBeNull();
    expect((await lost.usePasskey()).status).toBe(403);
    const own = `/api/server/people/${(await owner.viewer())?.id}`;
    expect((await owner.write('PATCH', own, { blocked: true })).status).toBe(400);
  });

  test('works with GitHub too', async () => {
    const ticket = newCode();
    vi.stubEnv('SETUP_CODE', ticket);
    const owner = openDevice();
    const adi = { ...someone('adirishi'), name: 'Adi' };
    expect((await owner.useGitHub(github, adi, ticket)).href).toBe(`${ORIGIN}/`);
    expect(await owner.viewer()).toMatchObject({
      name: 'Adi',
      account: '@adirishi',
      serverAdmin: true,
    });
  });
});

describe('strangers', () => {
  test('cannot get in through GitHub, and leave nobody behind', async () => {
    const owner = await setUp();
    const stranger = someone('stranger');
    for (const ticket of ['', 'a-guess-that-is-long-enough']) {
      const end = await openDevice().useGitHub(github, stranger, ticket);
      expect(end.pathname).toBe('/sign-in');
      expect(end.searchParams.get('error')).toBe('not_invited');
      expect(end.searchParams.get('error_description')).toBe('@stranger');
    }
    const server: ServerOverview = await (await owner.request('/api/server')).json();
    expect(server.people.map(({ account }) => account)).not.toContain('@stranger');
  });

  test('cannot create a passkey without a ticket, or use one the server does not know', async () => {
    await setUp();
    const stranger = openDevice();
    const guess = { ticket: 'a-guess-that-is-long-enough', name: 'Mallory' };
    expect((await stranger.createPasskey(guess)).status).toBe(404);
    expect((await stranger.createPasskey()).status).toBe(401);
    stranger.authenticator.create({ challenge: 'elsewhere' });
    expect((await stranger.usePasskey()).status).toBe(401);
    expect(await stranger.viewer()).toBeNull();
    expect((await stranger.request('/stats')).status).toBe(401);
  });

  test.each([
    ['a passkey made for another site', openAuthenticator('https://evil.example')],
    [
      'a device that does not check who holds it',
      openAuthenticator(ORIGIN, { checksPerson: false }),
    ],
  ])('cannot join with %s', async (_case, authenticator) => {
    const owner = await setUp();
    const ticket = await invite(owner);
    const stranger = openDevice({ authenticator });
    expect((await stranger.createPasskey({ ticket, name: 'Mallory' })).status).toBe(400);
    expect(await stranger.viewer()).toBeNull();
    // The link still works for the person it was meant for.
    expect(await stranger.describe(ticket)).toBeDefined();
  });
});

describe('invitation links', () => {
  test('say who they are from, and give one person that role', async () => {
    const owner = await setUp();
    const ticket = await invite(owner, 'writer');
    const sam = openDevice();
    expect(await sam.describe(ticket)).toMatchObject({
      kind: 'invitation',
      name: 'Sam',
      role: 'writer',
      invitedBy: 'Adi',
    });
    expect((await sam.createPasskey({ ticket, name: 'Sam Whitlock' })).status).toBe(200);
    expect(await sam.viewer()).toMatchObject({ name: 'Sam Whitlock', serverAdmin: false });
    expect(await rolesOf(sam)).toEqual([['Default', 'writer']]);

    const late = await openDevice().useGitHub(github, someone(), ticket);
    expect(late.searchParams.get('error')).toBe('not_invited');
  });

  test('let in one of two people who open the same one together', async () => {
    const owner = await setUp();
    const ticket = await invite(owner);
    const devices = [openDevice(), openDevice()];
    await Promise.all(devices.map((device) => device.createPasskey({ ticket, name: 'Sam' })));
    const viewers = await Promise.all(devices.map((device) => device.viewer()));
    expect(viewers.filter((viewer) => viewer !== null)).toHaveLength(1);
  });

  test('stop working after a week, or when an admin cancels them', async () => {
    const owner = await setUp();
    const cancelled = await invite(owner, 'writer', DEFAULT, 'Cancelled');
    const path = `${DEFAULT}/invitations`;
    const listed: PendingInvitation[] = await (await owner.request(path)).json();
    const invitation = listed.find(({ name }) => name === 'Cancelled');
    expect(JSON.stringify(listed)).not.toContain(cancelled);
    expect((await owner.write('DELETE', `${path}/${invitation?.id}`)).status).toBe(204);
    expect(await openDevice().describe(cancelled)).toBeUndefined();

    const old = await invite(owner);
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
    expect((await openDevice().createPasskey({ ticket: old, name: 'Sam' })).status).toBe(404);
  });

  test('add a second organization to someone who is signed in', async () => {
    const owner = await setUp();
    const sam = await join(owner, 'reader');
    const mobile = await createOrganization(owner, 'Mobile');
    const ticket = await invite(owner, 'admin', mobile);

    expect((await sam.write('POST', '/api/auth/join', { ticket })).status).toBe(204);
    expect(await rolesOf(sam)).toEqual([
      ['Default', 'reader'],
      ['Mobile', 'admin'],
    ]);
    // An organization's admin invites to that one only.
    expect(
      (await sam.write('POST', `${mobile}/invitations`, { name: 'A', role: 'reader' })).status,
    ).toBe(201);
    expect(
      (await sam.write('POST', `${DEFAULT}/invitations`, { name: 'A', role: 'reader' })).status,
    ).toBe(403);
  });

  test('cannot bring back someone who used one and was then removed', async () => {
    const owner = await setUp();
    const [passkeyTicket, githubTicket] = [
      await invite(owner, 'admin'),
      await invite(owner, 'admin'),
    ];
    const withPasskey = openDevice();
    await withPasskey.createPasskey({ ticket: passkeyTicket, name: 'Sam' });
    const withGitHub = openDevice();
    const mei = someone();
    await withGitHub.useGitHub(github, mei, githubTicket);
    for (const device of [withPasskey, withGitHub]) {
      const id = (await device.viewer())?.id;
      expect((await owner.write('DELETE', `${DEFAULT}/people/${id}`)).status).toBe(204);
    }

    const again = await withPasskey.write('POST', '/api/auth/join', { ticket: passkeyTicket });
    expect(again.status).toBe(409);
    expect(await rolesOf(withPasskey)).toEqual([]);
    const end = await openDevice().useGitHub(github, mei, githubTicket);
    expect(end.searchParams.get('error')).toBe('not_invited');
  });

  test('are not used up by someone who is in the organization already', async () => {
    const owner = await setUp();
    const mobile = await createOrganization(owner, 'Already In');
    const sam = await join(owner, 'admin', mobile);
    const ticket = await invite(sam, 'reader', mobile);

    // A server admin is in every organization, without being on its list of people.
    for (const device of [owner, sam]) {
      expect((await device.write('POST', '/api/auth/join', { ticket })).status).toBe(409);
    }
    expect(await rolesOf(sam)).toEqual([['Already In', 'admin']]);
    expect(await openDevice().describe(ticket)).toBeDefined();
  });

  test('are not in the database, and neither is the setup code', async () => {
    const owner = await setUp();
    const ticket = await invite(owner);
    const db = useDatabase();
    const { rows: tables } = await db.sql<{ rows: { name: string }[] }>`
      SELECT name FROM sqlite_master WHERE type = 'table'`;
    const dump = await Promise.all(
      tables.map(({ name }) => db.prepare(`SELECT * FROM "${name}"`).all()),
    );
    expect(JSON.stringify(dump)).toContain('"Sam"');
    expect(JSON.stringify(dump)).not.toContain(ticket);
    expect(JSON.stringify(dump)).not.toContain(process.env.SETUP_CODE);
  });
});

describe('people on a personal server', () => {
  test('come back with their passkey, until an admin removes them', async () => {
    const owner = await setUp();
    const sam = await join(owner);
    const before = await sam.viewer();
    expect((await sam.write('POST', '/api/auth/sign-out')).status).toBe(204);
    expect(await sam.viewer()).toBeNull();
    expect((await sam.usePasskey()).status).toBe(200);
    expect(await sam.viewer()).toEqual(before);

    await owner.write('DELETE', `${DEFAULT}/people/${before?.id}`);
    expect((await sam.usePasskey()).status).toBe(403);
    expect((await sam.usePasskey('a-guess-that-is-long-enough')).status).toBe(403);
    expect((await sam.usePasskey(await invite(owner, 'reader'))).status).toBe(200);
    expect(await sam.viewer()).toMatchObject({
      id: before?.id,
      organizations: [{ role: 'reader' }],
    });
  });

  test('are known by their GitHub ID, not by a username that can pass to someone else', async () => {
    const owner = await setUp();
    const sam = someone('sam');
    const device = openDevice();
    await device.useGitHub(github, sam, await invite(owner));
    const before = (await device.viewer())?.id;

    await device.useGitHub(github, { ...sam, login: 'sam-renamed' });
    expect(await device.viewer()).toMatchObject({ id: before, account: '@sam-renamed' });
    const other = await openDevice().useGitHub(github, someone('sam'));
    expect(other.searchParams.get('error')).toBe('not_invited');
  });

  test('add passkeys, and remove all but their last way to sign in', async () => {
    const owner = await setUp();
    const sam = await join(owner);
    const [first] = await passkeysOf(sam);
    expect((await sam.write('DELETE', `/api/passkeys/${first?.id}`)).status).toBe(409);

    expect((await sam.createPasskey()).status).toBe(200);
    expect(await passkeysOf(sam)).toHaveLength(2);
    expect((await owner.write('DELETE', `/api/passkeys/${first?.id}`)).status).toBe(409);
    expect((await sam.write('DELETE', `/api/passkeys/${first?.id}`)).status).toBe(204);
    expect(await passkeysOf(sam)).toHaveLength(1);
    expect((await sam.usePasskey()).status).toBe(200);
  });

  test('see each passkey under the ID their password manager has for it', async () => {
    const sam = await join(await setUp());
    const { id } = sam.authenticator.get({ challenge: '' });

    expect(await passkeysOf(sam)).toMatchObject([{ credentialId: id }]);
  });

  test('keep their last passkey on a server that turned GitHub off', async () => {
    const owner = await setUp();
    const sam = openDevice();
    await sam.useGitHub(github, someone(), await invite(owner));
    await sam.createPasskey();
    vi.stubEnv('PERSONAL_SIGN_IN', 'passkey');

    const [only] = await passkeysOf(sam);
    expect((await sam.write('DELETE', `/api/passkeys/${only?.id}`)).status).toBe(409);
  });

  test('show up in the list and the log', async () => {
    const owner = await setUp('Log Owner');
    const mobile = await createOrganization(owner, 'Logged');
    await join(owner, 'writer', mobile);

    const people: Person[] = await (await owner.request(`${mobile}/people`)).json();
    expect(people).toMatchObject([
      { name: 'Sam', account: 'Passkey', role: 'writer', signedIn: true, serverAdmin: false },
    ]);
    const log: ActivityEntry[] = await (await owner.request(`${mobile}/activity`)).json();
    expect(new Set(log.map(({ actor, change }) => `${actor}: ${change.kind}`))).toEqual(
      new Set([
        'Log Owner: organization-created',
        'Log Owner: person-invited',
        'Sam: person-joined',
      ]),
    );
  });
});

describe('company and personal sign-in', () => {
  const company = {
    OIDC_ISSUER: 'http://127.0.0.1:9',
    OIDC_CLIENT_ID: 'cache',
    OIDC_CLIENT_SECRET: 'secret',
    ADMIN_EMAILS: 'root@acme.com',
  };

  test.each([
    ['both kinds at once', company, 'OIDC_ISSUER or PERSONAL_SIGN_IN, not both'],
    ['GitHub without its app', { GITHUB_CLIENT_ID: undefined }, 'needs GITHUB_CLIENT_ID'],
    ['a setup code that is easy to guess', { SETUP_CODE: '123456' }, 'SETUP_CODE'],
    [
      'passkeys at an address where browsers refuse them',
      { SERVER_URL: 'http://cache.lan' },
      'needs an https:// SERVER_URL',
    ],
    ['a method that does not exist', { PERSONAL_SIGN_IN: 'password' }, 'PERSONAL_SIGN_IN'],
  ])('refuses to run with %s', async (_case, settings, reason) => {
    for (const [name, value] of Object.entries(settings)) {
      vi.stubEnv(name, value);
    }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await send('/api/session')).status).toBe(500);
    expect(log.mock.calls.join('\n')).toContain(reason);
  });

  test('a server that moves to its company’s sign-in ends the sessions it had', async () => {
    const owner = await setUp();
    vi.stubEnv('PERSONAL_SIGN_IN', undefined);
    for (const [name, value] of Object.entries(company)) {
      vi.stubEnv(name, value);
    }
    expect(await owner.viewer()).toBeNull();
    const response = await owner.write('POST', '/api/auth/passkey/sign-in-options', {});
    expect(response.status).toBe(404);
  });

  test('a server that leaves its company’s sign-in can be set up from a browser still signed in', async () => {
    const provider = await startIdentityProvider();
    onTestFinished(() => provider.close());
    vi.stubEnv('PERSONAL_SIGN_IN', undefined);
    for (const [name, value] of Object.entries({ ...company, OIDC_ISSUER: provider.issuer })) {
      vi.stubEnv(name, value);
    }
    const tab = openTab();
    const root = { sub: 'root', email: 'root@acme.com', name: 'Root' };
    await openBrowser(provider, { tab }).signIn(root);
    expect(await tab.viewer()).toMatchObject({ account: 'root@acme.com' });

    vi.stubEnv('OIDC_ISSUER', undefined);
    vi.stubEnv('PERSONAL_SIGN_IN', 'passkey');
    const ticket = `${newCode()}\n`;
    vi.stubEnv('SETUP_CODE', ticket);
    const device = openDevice({ tab });
    expect((await device.createPasskey({ ticket, name: 'Adi' })).status).toBe(200);
    expect(await device.viewer()).toMatchObject({ name: 'Adi', serverAdmin: true });
  });

  test('each only has its own routes, and only the methods it turned on', async () => {
    const owner = await setUp();
    const byEmail = { email: 'sam@acme.com', role: 'reader' };
    expect((await owner.write('POST', `${DEFAULT}/people`, byEmail)).status).toBe(404);
    expect((await owner.write('POST', '/api/auth/sign-in')).status).toBe(404);

    vi.stubEnv('PERSONAL_SIGN_IN', 'github');
    const response = await owner.write('POST', '/api/auth/passkey/sign-in-options', {});
    expect((await readError(response)).message).toBe('Passkeys are not turned on');
  });
});
