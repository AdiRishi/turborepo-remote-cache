import { useDatabase } from 'nitro/database';
import { expect, test, vi } from 'vitest';

import { send } from './support/client';

vi.mock('../src/custom-adapter', () => import('./support/memory-storage'));

test('a server without accounts leaves another app’s user and session tables alone', async () => {
  const db = useDatabase();
  await db.sql`CREATE TABLE "user" (id INTEGER PRIMARY KEY, handle TEXT)`;
  await db.sql`CREATE TABLE "session" (sid TEXT PRIMARY KEY, data TEXT)`;

  expect((await send('/stats')).status).toBe(200);

  const { rows } = await db.sql<{ rows: { name: string }[] }>`
    SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`;
  const names = rows.map(({ name }) => name);
  expect(names).toContain('cache_events');
  expect(names).not.toContain('account');
  expect(names).not.toContain('members');
});
