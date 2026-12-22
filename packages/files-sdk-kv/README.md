# @turborepo-remote-cache/files-sdk-kv

Store files in a Cloudflare Workers KV namespace through [Files SDK](https://files-sdk.dev). Install `files-sdk` as a peer dependency. See [package.json](package.json) for the supported version.

This example uses a Worker binding named `KV`. The report expires one day after upload.

```ts
import { kv } from '@turborepo-remote-cache/files-sdk-kv';
import { Files } from 'files-sdk';

const files = new Files({ adapter: kv({ binding: env.KV, expirationTtl: 60 * 60 * 24 }) });

await files.upload('reports/q3.pdf', body, { metadata: { owner: 'finance' } });
const file = await files.download('reports/q3.pdf', { as: 'stream' });
```

## Options

`kv(options)` returns an `Adapter<KVNamespace>`. Access the underlying binding through `files.raw`. The adapter exports `KvAdapterOptions` and uses the `KVNamespace` type from `@cloudflare/workers-types`.

| Option          | Type          | Description                                                                                                                                                                                        |
| --------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `binding`       | `KVNamespace` | Required. The Worker's KV namespace binding.                                                                                                                                                       |
| `expirationTtl` | `number`      | Optional. Seconds to keep a key after each `upload` or `copy`. Omit to keep keys until deleted. If set, use an integer of at least 60. Otherwise `kv()` throws a `FilesError` with code `Invalid`. |

## Storage format

Each file occupies one KV entry. The value holds the file's bytes. The adapter stores file information in the entry's JSON metadata so `head` and `list` can report the size without reading the file.

```json
{
    "size": 1234,
    "contentType": "application/pdf",
    "lastModified": 1760000000000,
    "metadata": { "owner": "finance" }
}
```

`lastModified` is the write time in milliseconds since the epoch. `metadata` holds the user metadata and is absent when the upload passed none. KV has no ETags, so `FileInfo.etag` is never set.

KV has no metadata-only read. For entries in this format, `head` and `exists` request the value as a stream and cancel it before reading the bytes. KV bills each operation as one read. The adapter avoids `list` for individual lookups because listings can lag behind reads and cost more per operation. [Entries written by other code](#entries-the-adapter-did-not-write) can require a full read.

## Capabilities

| Capability                               | Value   | Reason                                                                                        |
| ---------------------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| `metadata`                               | `true`  | User metadata is stored in the KV metadata.                                                   |
| `serverSideCopy`                         | `false` | `copy` reads the source value and writes it to the destination.                               |
| `rangeRead`                              | `false` | KV reads whole values.                                                                        |
| `delimiter`                              | `false` | KV lists keys flat, with no common prefixes.                                                  |
| `cacheControl`                           | `false` | KV stores no HTTP headers.                                                                    |
| `publicUrl`, `signedUrl`, `signedUpload` | `false` | KV has no URLs. `url()` and `signedUploadUrl()` throw a `FilesError` with code `Unsupported`. |
| `uploadProgress`, `resumable`            | `false` | KV writes a value in one call. The `Files` wrapper reports upload progress itself.            |
| `conditional`                            | none    | KV has no compare-and-set primitive.                                                          |

The `Files` wrapper refuses `range`, `delimiter`, and `cacheControl` with `Unsupported` before the adapter runs.

## Errors

- `download` and `head` of a missing key throw `NotFound`. `copy` throws `NotFound` for a missing source.
- `exists` returns `false` for a missing key.
- `delete` of a missing key does nothing.
- A write that breaks a KV limit throws `Invalid` before anything is written.
- Other KV failures reach the caller as `Provider` errors through the `Files` wrapper.

## Limits

| Limit    | Value               | Behavior                                                                                                                                                               |
| -------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key      | 512 bytes, UTF-8    | Every operation on a longer key throws `Invalid`.                                                                                                                      |
| Value    | 25 MiB              | `upload` throws `Invalid`. KV needs the size before the write, so a `ReadableStream` body is buffered in memory. The adapter cancels the stream once it passes 25 MiB. |
| Metadata | 1024 bytes, as JSON | Counts the whole stored object above, not only the user metadata. `upload` and `copy` throw `Invalid` when it is larger.                                               |
| List     | 1000 keys per page  | A larger `limit` is capped at 1000. `list` returns a `cursor` only when more pages exist.                                                                              |

KV is [eventually consistent](https://developers.cloudflare.com/kv/concepts/how-kv-works/). A write is usually visible immediately where it was made. Other locations can take a minute or more to see it.

## Entries the adapter did not write

A namespace can hold entries from other code, with no KV metadata or with metadata in another shape. The adapter treats every key as a file. When an entry's metadata is not the object above, it reports `contentType: 'application/octet-stream'`, with no `lastModified` and no `metadata`.

The adapter must read the value to determine its size.

- `head` reads the value, which KV caps at 25 MiB, and reports its byte length.
- `download` reads the value, reports its byte length, and serves those bytes. This applies to `as: 'stream'` too, so the reported size always matches the body.
- `list` cannot read values, so it reports `size: 0`. Use `head` when the real size matters.

`delete` removes the entry. `copy` writes the destination in this adapter's format, so `list` can report the copy's size.

To read the original metadata of such an entry, use the binding through `files.raw`.

## Development

```bash
pnpm --filter @turborepo-remote-cache/files-sdk-kv test
pnpm --filter @turborepo-remote-cache/files-sdk-kv typecheck
```

Tests run inside workerd through `@cloudflare/vitest-plugin`, against a Miniflare KV namespace.
