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
 * Requests JSON, and returns one of its texts.
 *
 * @param {string} field
 * @param {string} who
 * @param {URL} address
 * @param {RequestInit} init
 */
const requestText = async (field, who, address, init) => {
  const response = await fetch(address, init);
  /** @type {unknown} */
  const body = await response.json().catch(() => null);
  const fields = new Map(Object.entries(body ?? {}));
  const problem = String(fields.get('message') ?? response.statusText);
  const text = String(fields.get(field) ?? '');
  if (!response.ok || text === '') {
    throw new Error(`${who} answered ${response.status}: ${problem}`);
  }
  return text;
};

const run = async () => {
  const server = new URL(input('url'));

  // GitHub signs a statement about this job for the server's address, so no other service can use it there.
  const statement = new URL(required('ACTIONS_ID_TOKEN_REQUEST_URL'));
  statement.searchParams.set('audience', server.origin);
  const authorization = `Bearer ${required('ACTIONS_ID_TOKEN_REQUEST_TOKEN')}`;
  const signed = await requestText('value', 'GitHub', statement, { headers: { authorization } });

  const exchange = new URL('/ci/github', server);
  if (input('organization') !== '') {
    exchange.searchParams.set('organization', input('organization'));
  }
  const key = await requestText('key', server.origin, exchange, {
    method: 'POST',
    headers: { authorization: `Bearer ${signed}` },
  });

  // Before anything else prints it.
  console.log(`::add-mask::${key}`);
  const variables = { TURBO_API: server.origin, TURBO_TOKEN: key, TURBO_TEAM: input('team') };
  const lines = Object.entries(variables)
    .filter(([, text]) => text !== '')
    .map(([name, text]) => `${name}=${text}\n`);
  await appendFile(required('GITHUB_ENV'), lines.join(''));
  console.log(`turbo uses the cache at ${server.origin} for the rest of this job`);
};

try {
  await run();
} catch (error) {
  // Without the cache, the build is only slower.
  const message = error instanceof Error ? error.message : String(error);
  console.log(
    `::warning title=Turborepo Remote Cache::This job runs without the cache. ${message}`,
  );
}
