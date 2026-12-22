# Contributing

Thanks for helping improve Turborepo Remote Cache. A reproducible bug report or a fix for a confusing setup step is as welcome as a code change.

You can run the server, dashboard, and full test suite locally without a Cloudflare account.

## Set up the repository

Use Node.js 24 or later. [`.nvmrc`](../.nvmrc) pins the version CI uses, and [`package.json`](../package.json) pins pnpm.

```sh
git clone https://github.com/AdiRishi/turborepo-remote-cache.git
cd turborepo-remote-cache
pnpm install --frozen-lockfile
```

Run commands from the repository root. The checked-in `turbo.json` points to the maintainer's cache. If your shell exports `TURBO_TOKEN` for another project, unset it before running workspace commands. Without credentials, `turbo` uses the local cache.

## Run locally

| Goal                                                   | Command                                 |
| ------------------------------------------------------ | --------------------------------------- |
| Start the API, dashboard, and docs in development mode | `pnpm dev`                              |
| Work on the documentation site alone                   | `pnpm docs:dev`                         |
| Run the built Worker, including the dashboard          | `pnpm build` followed by `pnpm preview` |

The preview listens on `http://localhost:8787` and uses the local token `test-token`. Open the dashboard at that URL or check authentication in another terminal.

```sh
curl --fail-with-body -H 'Authorization: Bearer test-token' \
  http://localhost:8787/v8/artifacts/status
```

Expect `{"status":"enabled"}`. Stop the preview before running the end-to-end suite, which uses the same port.

## Where to make changes

See [AGENTS.md](../AGENTS.md) for project conventions and testing requirements.

- The [server](../apps/api) includes the API routes, storage selection, and cleanup task. Test the HTTP contract in [`tests/contract`](../apps/api/tests/contract) and CLI behavior in [`e2e`](../apps/api/e2e).
- The [dashboard](../apps/dashboard) builds the UI served at `/`. Read the [component and recording instructions](../apps/dashboard/AGENTS.md) before changing it.
- The [documentation site](../apps/docs/content) uses Blume. Read the relevant pages in `apps/docs/node_modules/blume/docs` before editing. Preserve published URLs or add redirects in [`blume.config.ts`](../apps/docs/blume.config.ts).
- The [Workers KV adapter](../packages/files-sdk-kv) lets Files SDK store files in a KV namespace. Keep server and Turborepo behavior in the API.
- The [spec package](../packages/spec) contains the upstream OpenAPI document and generated types. Use [the docs overlay](../apps/docs/openapi-overlay.yaml) to correct descriptions or examples without editing the upstream spec.

## Check your change

Run `pnpm check` for every change. It runs lint, type checks, tests, and builds. Use `pnpm lint:fix` to apply automatic fixes.

| If you changed                               | Also do this                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Anything the deployed Worker runs            | Run `pnpm test:e2e`. The suite starts a local Worker with Wrangler, then runs HTTP contract tests and real `turbo` builds against it. |
| A Wrangler configuration or the OpenAPI spec | Run `pnpm codegen`, commit the generated files, then run `pnpm codegen:check`.                                                        |
| Behavior or configuration                    | Update the matching guide in `apps/docs/content/`. Cover changed behavior with a focused test.                                        |

## Open a pull request

Keep each pull request focused. Use a branch name such as `fix/cache-expiry` or `docs/client-setup` and sign your commits. Explain what problem the change solves and how a reviewer can verify it. Link the related issue if there is one.

Follow the [Code of Conduct](CODE_OF_CONDUCT.md). [Report vulnerabilities privately](SECURITY.md).
