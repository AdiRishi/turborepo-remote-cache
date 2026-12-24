import type { IncomingMessage } from 'node:http';

import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, onTestFinished, test } from 'vitest';

import { runGitHubAction } from './support/github-action';

/** Answers requests the way GitHub or a cache server does. */
const listen = async (answer: (request: IncomingMessage) => { status?: number; body: object }) => {
  const server = createServer((request, response) => {
    const { status = 200, body } = answer(request);
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  onTestFinished(() => {
    server.close();
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The server has no port');
  }
  return `http://127.0.0.1:${address.port}`;
};

/** A GitHub that signs a statement about the job for whichever audience asks. */
const startJob = async () => {
  const github = await listen(({ url, headers }) => {
    const audience = new URL(String(url), 'http://github').searchParams.get('audience');
    return { body: { value: `for:${audience}:to:${headers.authorization}` } };
  });
  return {
    ACTIONS_ID_TOKEN_REQUEST_URL: `${github}/token?api-version=2.0`,
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'job',
  };
};

test('the action hands the job’s key to the steps after it, and hides it from the log first', async () => {
  const seen: (string | undefined)[] = [];
  const server = await listen(({ method, url, headers }) => {
    seen.push(`${method} ${url}`, headers.authorization);
    return { status: 201, body: { key: 'trc_job', expiresAt: 1, organization: 'Mobile' } };
  });
  const inputs = { url: `${server}/`, team: 'team_web', organization: 'mobile' };
  const { output, variables } = await runGitHubAction(inputs, await startJob());

  expect(seen).toEqual([
    'POST /ci/github?organization=mobile',
    `Bearer for:${server}:to:Bearer job`,
  ]);
  expect(variables).toEqual({ TURBO_API: server, TURBO_TOKEN: 'trc_job', TURBO_TEAM: 'team_web' });
  expect(output.indexOf('trc_job')).toBe('::add-mask::'.length);
  expect(output.split('trc_job')).toHaveLength(2);
  expect(output).toContain(`turbo uses the cache of Mobile at ${server}`);
});

test('the action lets the job go on when the server refuses it', async () => {
  const server = await listen(() => ({ status: 403, body: { message: 'No rule lets it in' } }));
  const { output, variables } = await runGitHubAction({ url: server }, await startJob());
  expect(variables).toEqual({});
  expect(output).toMatch(/^::warning .*got no key.*answered 403: No rule lets it in$/mu);
});

test('a server cannot set other variables or run commands in the job', async () => {
  const [key, message] = [
    'trc_job\nNODE_OPTIONS=--inspect',
    'No\n::set-output name=a::b ##[add-mask]a',
  ];
  const answers = [{ body: { key, organization: 'Mobile' } }, { status: 403, body: { message } }];
  for (const answer of answers) {
    const server = await listen(() => answer);
    const { output, variables } = await runGitHubAction({ url: server }, await startJob());
    expect(variables).toEqual({});
    expect(output).toMatch(/^::warning .*got no key/mu);
    expect(output).not.toMatch(/^(?:::set-output|NODE_OPTIONS)|##\[/mu);
  }
});

test('the action says which permission is missing', async () => {
  const { output, variables } = await runGitHubAction({ url: 'https://cache.example.com' }, {});
  expect(variables).toEqual({});
  expect(output).toMatch(/^::warning .*id-token: write/mu);
});
