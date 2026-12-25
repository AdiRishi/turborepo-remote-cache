import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';

const ENTRY = join(import.meta.dirname, '../../../../github-action/index.mjs');

/** Runs the GitHub Action the way a job does. Returns what it printed, and the variables that later steps get. */
export const runGitHubAction = async (
  inputs: Record<string, string>,
  job: Record<string, string | undefined>,
) => {
  const dir = await mkdtemp(join(tmpdir(), 'github-action-'));
  try {
    const file = join(dir, 'env');
    await writeFile(file, '');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      // The tests may run in a job of their own.
      ACTIONS_ID_TOKEN_REQUEST_URL: undefined,
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: undefined,
      ...job,
      GITHUB_ENV: file,
    };
    for (const [name, value] of Object.entries(inputs)) {
      env[`INPUT_${name.toUpperCase()}`] = value;
    }
    const child = spawn(process.execPath, [ENTRY], { env, stdio: ['ignore', 'pipe', 'inherit'] });
    const [output] = await Promise.all([text(child.stdout), once(child, 'close')]);
    if (child.exitCode !== 0) {
      throw new Error(`The action failed the job: ${output}`);
    }
    const lines = (await readFile(file, 'utf8')).split('\n').filter((line) => line !== '');
    const variables: Record<string, string> = Object.fromEntries(
      lines.map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
    );
    return { output, variables };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
