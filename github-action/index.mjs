// @ts-check
import { appendFile } from 'node:fs/promises';

/** @param {string} name */
const input = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? '').trim();

/** @param {string} name */
const required = (name) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is missing. Give the job "permissions: id-token: write", so that GitHub can say which repository it runs in.`,
    );
  }
  return value;
};

/**
 * Requests JSON, and returns its texts.
 *
 * @param {string} who
 * @param {URL} address
 * @param {RequestInit} init
 */
const requestTexts = async (who, address, init) => {
  const response = await fetch(address, { ...init, signal: AbortSignal.timeout(30_000) });
  /** @type {unknown} */
  const body = await response.json().catch(() => null);
  const texts = new Map(Object.entries(body ?? {}).map(([name, value]) => [name, String(value)]));
  if (!response.ok) {
    const problem = texts.get('message') ?? response.statusText;
    throw new Error(`${who} answered ${response.status}: ${problem}`);
  }
  return texts;
};

/**
 * The runner takes `::` at the start of a line for a command, and `##[` anywhere, so nothing the server says may
 * contain them there.
 *
 * @param {string} text
 */
const print = (text) => {
  console.log(text.replaceAll(/[\r\n]+/gu, ' ').replaceAll('##[', '['));
};

const run = async () => {
  const server = new URL(input('url'));

  // GitHub signs a statement about this job for the server's address, so no other service can use it there.
  const statement = new URL(required('ACTIONS_ID_TOKEN_REQUEST_URL'));
  statement.searchParams.set('audience', server.origin);
  const authorization = `Bearer ${required('ACTIONS_ID_TOKEN_REQUEST_TOKEN')}`;
  const signed = await requestTexts('GitHub', statement, { headers: { authorization } });

  const exchange = new URL('/ci/github', server);
  if (input('organization') !== '') {
    exchange.searchParams.set('organization', input('organization'));
  }
  const answer = await requestTexts(server.origin, exchange, {
    method: 'POST',
    headers: { authorization: `Bearer ${signed.get('value')}` },
  });

  const key = answer.get('key');
  if (!key) {
    throw new Error(`${server.origin} isn't a Turborepo Remote Cache server with accounts`);
  }

  // Before anything else prints it.
  print(`::add-mask::${key}`);
  const variables = { TURBO_API: server.origin, TURBO_TOKEN: key, TURBO_TEAM: input('team') };
  // Another line would set another variable, for every later step.
  if (Object.values(variables).some((text) => /[\r\n]/u.test(text))) {
    throw new Error('The key or the team contains a line break');
  }
  const lines = Object.entries(variables)
    .filter(([, text]) => text !== '')
    .map(([name, text]) => `${name}=${text}\n`);
  await appendFile(required('GITHUB_ENV'), lines.join(''));
  print(`turbo uses the cache of ${answer.get('organization')} at ${server.origin} in this job`);
};

try {
  await run();
} catch (error) {
  // Without the cache, the build is only slower.
  const message = error instanceof Error ? error.message : String(error);
  print(`::warning title=Turborepo Remote Cache::This job got no key for the cache. ${message}`);
}
