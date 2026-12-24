import type { components } from '@turborepo-remote-cache/spec';

import { defineHandler } from 'nitro';

import { readArtifact, toStoredMetadata, UploadHeaders } from '../../../utils/artifacts';
import { parseInput, toHttpError } from '../../../utils/http';
import { recordTransfer } from '../../../utils/stats';
import { useStorage } from '../../../utils/storage';

export default defineHandler(async (event) => {
  const { team, key } = readArtifact(event);
  const headers = parseInput(UploadHeaders, Object.fromEntries(event.req.headers));
  event.res.status = 202;

  if (event.context.access !== 'full') {
    // A 403 makes `turbo` 2.11.10 stop reading from the cache too, and older versions warn for every task.
    // Vercel's cache also accepts these uploads and drops them. `turbo` reports a failed request when the
    // Worker answers before the whole body arrives, so read it to the end.
    await event.req.body?.pipeTo(new WritableStream());
    return { urls: [] } satisfies components['schemas']['ArtifactUploadResponse'];
  }

  await useStorage(event)
    .upload(key, event.req.body ?? new Uint8Array(), { metadata: toStoredMetadata(headers) })
    .catch(toHttpError);
  recordTransfer(event, {
    team,
    direction: 'upload',
    bytes: Number(headers['content-length']),
    taskDurationMs: Number(headers['x-artifact-duration'] ?? 0),
  });

  const url = new URL(event.url);
  url.search = new URLSearchParams({ teamId: team }).toString();
  return { urls: [url.href] } satisfies components['schemas']['ArtifactUploadResponse'];
});
