import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const headersPath = path.resolve(import.meta.dirname, '../dist/_headers');

const current = await readFile(headersPath, 'utf8');
const missingRules = [
  '/llms.txt',
  '/llms-full.txt',
  '/agent-readability.json',
  '/openapi.json',
  '/blume-search.json',
  '/api/docs/*',
  '/.well-known/*',
]
  .map((route) => `${route}\n  X-Robots-Tag: noindex`)
  .filter((rule) => !current.includes(rule));

if (missingRules.length > 0) {
  const separator = current.endsWith('\n') ? '' : '\n';
  await writeFile(headersPath, `${current}${separator}${missingRules.join('\n')}\n`);
}
