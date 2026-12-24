import { beforeAll, expect, onTestFinished, test } from 'vitest';

import type { TaskCache } from './support/workspace';

import { runGitHubAction } from '../tests/support/github-action';
import { openDevice } from '../tests/support/personal';
import { createWorkspace } from './support/workspace';

const origin = process.env.E2E_PERSONAL_URL;
const ticket = process.env.E2E_SETUP_CODE;
if (origin === undefined || ticket === undefined) {
  throw new Error(
    'Set E2E_PERSONAL_URL and E2E_SETUP_CODE. `pnpm test:e2e` starts a server for them.',
  );
}

const newDevice = () =>
  openDevice({ origin, transport: (path, init) => fetch(new URL(path, origin), init) });

const owner = newDevice();

const refuse = () => Promise.reject(new Error('turbo asked for another key'));

const sourcesOf = (tasks: Record<string, TaskCache>) =>
  new Set(Object.values(tasks).map(({ source }) => source ?? 'MISS'));

beforeAll(() => owner.createPasskey({ ticket, name: 'Adi' }));

test('the built server lets its owner in with a passkey, and then whoever they invite', async () => {
  expect(await owner.viewer()).toMatchObject({ name: 'Adi', serverAdmin: true });
  expect((await newDevice().createPasskey({ ticket, name: 'Mallory' })).status).toBe(404);

  const invitations = '/api/organizations/default/invitations';
  const invited = await owner.write('POST', invitations, { name: 'Sam', role: 'writer' });
  const { link }: { link: string } = await invited.json();
  const sam = newDevice();
  const joining = { ticket: new URL(link).hash.slice(1), name: 'Sam' };
  expect((await sam.createPasskey(joining)).status).toBe(200);
  expect((await sam.write('POST', '/api/auth/sign-out')).status).toBe(204);
  expect((await sam.usePasskey()).status).toBe(200);
  expect(await sam.viewer()).toMatchObject({ name: 'Sam', organizations: [{ role: 'writer' }] });
});

test('turbo shares a cache through the keys of one organization, and no further', async () => {
  const created = await owner.write('POST', '/api/organizations', { name: 'Side Project' });
  const { id }: { id: string } = await created.json();
  const keyFor = async (organization: string, role: 'reader' | 'writer') => {
    const path = `/api/organizations/${organization}/keys`;
    const response = await owner.write('POST', path, { name: 'CI', role, days: null });
    const { key }: { key: string } = await response.json();
    return key;
  };
  const workspace = await createWorkspace();
  onTestFinished(() => workspace.remove());
  const sourcesWith = async (name: string, key: string) => {
    const env = { TURBO_API: origin, TURBO_TOKEN: key };
    const { tasks } = await (await workspace.clone(name, { team: 'team_shared', env })).build();
    return sourcesOf(tasks);
  };

  // A reader builds without storing anything, so the writer after it still has to.
  expect(await sourcesWith('reader-first', await keyFor(id, 'reader'))).toEqual(new Set(['MISS']));
  expect(await sourcesWith('writer', await keyFor(id, 'writer'))).toEqual(new Set(['MISS']));
  expect(await sourcesWith('reader', await keyFor(id, 'reader'))).toEqual(new Set(['REMOTE']));
  expect(await sourcesWith('elsewhere', await keyFor('default', 'writer'))).toEqual(
    new Set(['MISS']),
  );
});

test('turbo login gives a machine its own key, and a new one once that is revoked', async () => {
  const workspace = await createWorkspace();
  onTestFinished(() => workspace.remove());
  const env = { TURBO_API: origin, TURBO_LOGIN: origin, TURBO_TOKEN: undefined };
  const machine = await workspace.clone('laptop', { team: 'team_login', env });
  const other = await workspace.clone('desktop', { team: 'team_login', env });
  const approve = async (address: string) => {
    const { origin: site, pathname, searchParams } = new URL(address);
    expect([site, pathname]).toEqual([origin, '/turborepo/token']);
    const wanted = { organization: 'default', name: 'Laptop', role: 'writer', days: 30 };
    const { key }: { key: string } = await (await owner.write('POST', '/api/keys', wanted)).json();
    const callback = new URL(String(searchParams.get('redirect_uri')));
    callback.search = new URLSearchParams({
      token: key,
      state: String(searchParams.get('state')),
    }).toString();
    const back = await fetch(callback, { redirect: 'manual' });
    expect(back.headers.get('location')).toBe(`${origin}/turborepo/success`);
  };

  expect(await machine.login(approve)).toContain('authorized for Adi');
  expect(sourcesOf((await machine.build()).tasks)).toEqual(new Set(['MISS']));
  await other.login(approve);
  expect(sourcesOf((await other.build()).tasks)).toEqual(new Set(['REMOTE']));

  expect(await machine.login(refuse)).toContain('Using existing login');
  const keys: { id: string; name: string }[] = await (
    await owner.request('/api/keys?organization=default')
  ).json();
  for (const { id } of keys) {
    await owner.write('DELETE', `/api/keys/${id}`);
  }
  expect(await machine.login(approve)).not.toContain('Using existing login');
});

// GitHub only signs statements for its own jobs, and not for pull requests from forks.
test.skipIf(process.env.ACTIONS_ID_TOKEN_REQUEST_URL === undefined)(
  'a job on GitHub Actions uses the cache without a stored key',
  async () => {
    const rules = '/api/organizations/default/ci-rules';
    const rule = { repository: process.env.GITHUB_REPOSITORY, branch: null, role: 'writer' };
    expect((await owner.write('POST', rules, rule)).status).toBe(204);
    const { variables } = await runGitHubAction({ url: origin, team: 'team_ci' }, process.env);
    // Without them, the build would use the other server of these tests, and pass.
    expect(variables.TURBO_API).toBe(origin);
    expect(variables.TURBO_TOKEN).toMatch(/^trc_/u);

    const workspace = await createWorkspace();
    onTestFinished(() => workspace.remove());
    for (const source of ['MISS', 'REMOTE']) {
      const machine = await workspace.clone('runner', { team: 'team_ci', env: variables });
      expect(sourcesOf((await machine.build()).tasks)).toEqual(new Set([source]));
    }
  },
);

test.each(['/join', '/keys', '/passkeys', '/turborepo/token', '/turborepo/success'])(
  'the server opens the dashboard at %s',
  async (path) => {
    const response = await fetch(new URL(path, origin));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<title>Turborepo Remote Cache</title>');
  },
);
