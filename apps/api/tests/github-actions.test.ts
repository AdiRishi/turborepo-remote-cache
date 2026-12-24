import type { ActivityEntry, CiRule, Key } from '@turborepo-remote-cache/dashboard/contract';

import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import { openBrowser, ORIGIN } from './support/browser';
import { clientFor, send } from './support/client';
import { startIdentityProvider } from './support/identity-provider';

vi.mock('../src/custom-adapter', () => import('./support/memory-storage'));

const provider = await startIdentityProvider();
afterAll(() => provider.close());

const GITHUB = 'https://token.actions.githubusercontent.com';
const HOUR = 60 * 60 * 1000;

const github = await generateKeyPair('RS256');
const jwks = { keys: [{ ...(await exportJWK(github.publicKey)), kid: 'github', alg: 'RS256' }] };
const network = globalThis.fetch;
vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
  input.toString() === `${GITHUB}/.well-known/jwks`
    ? Promise.resolve(Response.json(jwks))
    : network(input, init),
);

const signedIn = async (sub: string = crypto.randomUUID()) => {
  const browser = openBrowser(provider);
  await browser.signIn({ sub, email: `${sub}@acme.com`, name: sub });
  return browser;
};
type Browser = Awaited<ReturnType<typeof signedIn>>;

const newRepository = () => {
  const id = crypto.randomUUID();
  return { repository: `acme/${id}`, repository_id: id, repository_owner_id: 'acme' };
};

/** What GitHub says about a push to `main`, apart from what a test changes. */
const claimsOf = (changes: Record<string, string>) => ({
  ref: 'refs/heads/main',
  event_name: 'push',
  ...changes,
});

const sign = (
  claims: Record<string, string>,
  { issuer = GITHUB, audience = ORIGIN, expires = '5m', key = github.privateKey } = {},
) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'github' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(Math.floor(Date.now() / 1000) - 600)
    .setExpirationTime(expires)
    .sign(key);

const exchange = (statement: string, search = '') =>
  send(`/ci/github${search}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${statement}` },
  });

const keyFor = async (claims: Record<string, string>, search?: string) => {
  const response = await exchange(await sign(claimsOf(claims)), search);
  expect(response.status).toBe(201);
  const body: { key: string; expiresAt: number } = await response.json();
  return body;
};

const statusOf = async (claims: Record<string, string>) =>
  (await exchange(await sign(claimsOf(claims)))).status;

const accessWith = async (key: string) => {
  const response = await clientFor(send, key).authorized('/v8/artifacts/status');
  return response.ok ? response.json() : response.status;
};
const WRITES = { status: 'enabled' };
const READS = { status: 'enabled', readOnly: true };

const rulesPath = (organization = 'default') => `/api/organizations/${organization}/ci-rules`;

const allow = async (
  root: Browser,
  rule: { repository: string; branch?: string | null; role?: string },
  organization?: string,
) => {
  const body = { branch: null, role: 'writer', ...rule };
  expect((await root.write('POST', rulesPath(organization), body)).status).toBe(204);
};

const rulesOf = async (root: Browser, repository: string) => {
  const rules: CiRule[] = await (await root.request(rulesPath())).json();
  return rules.filter((rule) => rule.repository === repository);
};

const createOrganization = async (root: Browser) => {
  const response = await root.write('POST', '/api/organizations', { name: 'Mobile' });
  const { id }: { id: string } = await response.json();
  return id;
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
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('a job on GitHub', () => {
  test('gets a key that does what the rule says, until its job must be over', async () => {
    const root = await signedIn('root');
    const [writer, reader] = [newRepository(), newRepository()];
    await allow(root, { repository: writer.repository, branch: 'main' });
    await allow(root, { repository: reader.repository, role: 'reader' });

    const { key, expiresAt } = await keyFor(writer);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 6 * HOUR);
    expect(await accessWith(key)).toEqual(WRITES);
    const pullRequest = { event_name: 'pull_request', ref: 'refs/pull/7/merge' };
    expect(await accessWith((await keyFor({ ...reader, ...pullRequest })).key)).toEqual(READS);

    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 5.9 * HOUR);
    expect(await accessWith(key)).toEqual(WRITES);
    vi.setSystemTime(expiresAt + 1);
    expect(await accessWith(key)).toBe(401);
  });

  test('gets the most that any of its rules allows', async () => {
    const root = await signedIn('root');
    const repository = newRepository();
    await allow(root, { ...repository, role: 'reader' });
    await allow(root, { ...repository, branch: 'main' });
    expect(await accessWith((await keyFor(repository)).key)).toEqual(WRITES);
    const elsewhere = { ...repository, ref: 'refs/heads/fix' };
    expect(await accessWith((await keyFor(elsewhere)).key)).toEqual(READS);
  });

  // GitHub names the default branch for all of these, whoever started them.
  test.each([
    ['another branch', { ref: 'refs/heads/fix' }],
    ['a tag with the name of the branch', { ref: 'refs/tags/main' }],
    ['a pull request', { event_name: 'pull_request', ref: 'refs/pull/7/merge' }],
    ['a pull request that runs on the target branch', { event_name: 'pull_request_target' }],
    ['a workflow that another one started', { event_name: 'workflow_run' }],
    ['a comment', { event_name: 'issue_comment' }],
  ])('gets nothing from a rule for a branch when it is for %s', async (_case, claims) => {
    const root = await signedIn('root');
    const repository = newRepository();
    await allow(root, { ...repository, branch: 'main' });
    expect(await statusOf({ ...repository, ...claims })).toBe(403);
    expect(await statusOf(repository)).toBe(201);
  });

  test('gets nothing when no rule names its repository', async () => {
    expect(await statusOf(newRepository())).toBe(403);
  });

  test('gets nothing with a statement that GitHub did not just sign for this server', async () => {
    const root = await signedIn('root');
    const repository = newRepository();
    await allow(root, repository);
    const claims = claimsOf(repository);
    const stranger = await generateKeyPair('RS256');
    const statements = await Promise.all([
      sign(claims, { audience: 'https://github.com/acme' }),
      sign(claims, { issuer: 'https://token.example.com' }),
      sign(claims, { expires: '-1m' }),
      sign(claims, { key: stranger.privateKey }),
    ]);
    for (const statement of [...statements, 'nonsense', '']) {
      expect((await exchange(statement)).status).toBe(401);
    }
  });

  test('is recognized by its repository and owner, so nobody can take over the name', async () => {
    const root = await signedIn('root');
    const repository = newRepository();
    await allow(root, { repository: repository.repository.toUpperCase() });
    expect(await statusOf(repository)).toBe(201);
    expect(await statusOf({ ...repository, repository_id: 'another' })).toBe(403);
    expect(await statusOf({ ...repository, repository_owner_id: 'buyer' })).toBe(403);
    expect(await statusOf({ ...repository, repository: 'acme/renamed' })).toBe(201);
  });

  test('loses its key with the rule', async () => {
    const root = await signedIn('root');
    const repository = newRepository();
    await allow(root, repository);
    const { key } = await keyFor(repository);
    const [rule] = await rulesOf(root, repository.repository);
    const path = `${rulesPath()}/${rule?.id}`;
    const elsewhere = `${rulesPath(await createOrganization(root))}/${rule?.id}`;
    expect((await root.write('DELETE', elsewhere)).status).toBe(404);
    expect(await accessWith(key)).toEqual(WRITES);
    expect((await root.write('DELETE', path)).status).toBe(204);
    expect(await accessWith(key)).toBe(401);
    expect(await statusOf(repository)).toBe(403);
    expect((await root.write('DELETE', path)).status).toBe(404);
  });

  test('has to name the organization when several of them have rules for its repository', async () => {
    const root = await signedIn('root');
    const mobile = await createOrganization(root);
    const repository = newRepository();
    await allow(root, { ...repository, branch: 'main', role: 'reader' });
    await allow(root, repository, mobile);
    expect(await statusOf(repository)).toBe(409);
    // Only one of them covers this job, and it must not end up there without saying so.
    expect(await statusOf({ ...repository, ref: 'refs/heads/fix' })).toBe(409);
    const [ours, theirs] = [
      await keyFor(repository, '?organization=default'),
      await keyFor(repository, `?organization=${mobile}`),
    ];
    expect([await accessWith(ours.key), await accessWith(theirs.key)]).toEqual([READS, WRITES]);
  });
});

describe('the rules', () => {
  test('are for admins, who see them and what changed, and not the keys of each job', async () => {
    const root = await signedIn('root');
    const claims = newRepository();
    const { repository } = claims;
    await allow(root, { repository, branch: 'main' });
    await keyFor(claims);
    expect(await rulesOf(root, repository)).toMatchObject([{ branch: 'main', role: 'writer' }]);
    const keys: Key[] = await (await root.request('/api/organizations/default/keys')).json();
    expect(keys.map(({ name }) => name)).not.toContain(repository);
    const activity = '/api/organizations/default/activity';
    const [latest]: ActivityEntry[] = await (await root.request(activity)).json();
    expect(latest?.change).toEqual({ kind: 'ci-allowed', subject: repository, role: 'writer' });

    const reader = await signedIn();
    const rule = { repository, branch: null, role: 'writer' };
    expect((await reader.request(rulesPath())).status).toBe(403);
    expect((await reader.write('POST', rulesPath(), rule)).status).toBe(403);
  });

  test.each(['acme', 'acme/web/api', 'https://github.com/acme/web', '*/web', 'acme/*'])(
    'refuse %s, which is no repository',
    async (repository) => {
      const root = await signedIn('root');
      const rule = { repository, branch: null, role: 'reader' };
      expect((await root.write('POST', rulesPath(), rule)).status).toBe(400);
    },
  );
});

test('a server without accounts gives no keys', async () => {
  vi.unstubAllEnvs();
  expect(await statusOf(newRepository())).toBe(404);
});
