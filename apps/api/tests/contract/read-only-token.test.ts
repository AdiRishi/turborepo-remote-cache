import { describe, expect, test, vi } from 'vitest';

import {
  clientFor,
  randomHash,
  READ_TOKEN,
  readError,
  send,
  uploadArtifact,
} from '../support/client';

vi.mock('../../src/custom-adapter', () => import('../support/memory-storage'));

const reader = clientFor(send, READ_TOKEN);

const artifact = () => crypto.getRandomValues(new Uint8Array(64));

describe('a read-only token', () => {
  test('finds and downloads artifacts', async () => {
    const hash = randomHash();
    const body = artifact();
    await uploadArtifact({ hash, body });

    const found = await reader.authorized('/v8/artifacts', {
      method: 'POST',
      body: JSON.stringify({ hashes: [hash] }),
    });
    expect(await found.json()).toMatchObject({ [hash]: { size: 64 } });
    const download = await reader.authorized(`/v8/artifacts/${hash}`);
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(body);
  });

  test('has its uploads accepted but not stored, so clients keep reading', async () => {
    const missing = randomHash();
    const existing = randomHash();
    const original = artifact();
    await uploadArtifact({ hash: existing, body: original });

    // A Worker that answers before it reads a body this large resets some of the connections.
    const body = new Uint8Array(1024 * 1024);
    const hashes = [missing, existing, ...Array.from({ length: 10 }, randomHash)];
    const uploads = await Promise.all(
      hashes.map(async (hash) => {
        const upload = await reader.uploadArtifact({ hash, body });
        return { status: upload.status, body: await upload.json() };
      }),
    );
    expect(uploads).toEqual(hashes.map(() => ({ status: 202, body: { urls: [] } })));

    expect((await reader.authorized(`/v8/artifacts/${missing}`)).status).toBe(404);
    const download = await reader.authorized(`/v8/artifacts/${existing}`);
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(original);
  });

  test('is reported as read-only, so turbo skips uploads', async () => {
    const response = await reader.authorized('/v8/artifacts/status');
    expect(await response.json()).toEqual({ status: 'enabled', readOnly: true });
  });

  test('cannot run cleanup', async () => {
    const response = await reader.authorized('/internal/delete-expired-objects', {
      method: 'POST',
      body: JSON.stringify({ expireInHours: 1_000_000 }),
    });
    expect(response.status).toBe(403);
    expect((await readError(response)).code).toBe('forbidden');
  });
});
