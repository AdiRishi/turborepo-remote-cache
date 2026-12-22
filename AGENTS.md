# Turborepo Remote Cache

This self-hosted cache runs on Cloudflare Workers by default. Nitro builds the server for other platforms. Files SDK stores the artifacts.

## Where to make changes

- `apps/api` contains the server and its tests.
- `apps/dashboard` builds the dashboard served at `/`. Read [its instructions](apps/dashboard/AGENTS.md) before editing components or updating the README recording.
- `apps/docs` uses Blume. Read the relevant pages in `apps/docs/node_modules/blume/docs` before editing the site. Preserve public URLs or add redirects in `apps/docs/blume.config.ts`.
- `packages/files-sdk-kv` is a standalone Workers KV adapter for Files SDK. Keep server and Turborepo logic in `apps/api`.
- `packages/spec` contains the upstream OpenAPI spec and generated types. Put documentation corrections in `apps/docs/openapi-overlay.yaml`. Use `pnpm spec:sync` to refresh the upstream spec.
- [CI](.github/workflows/ci.yml) deploys the documentation Worker configured in `apps/docs/wrangler.jsonc` to `turborepo-remote-cache.dev`. Cloudflare zone rules redirect the `www` and `cloudflare` subdomains to the apex.

## Check your changes

Run commands from the repository root. The checked-in `turbo.json` points to the maintainer's cache. Keep credentials for other deployments out of the build environment.

- For every change, run `pnpm check`. It runs lint, type checks, tests, and builds. Use `pnpm lint:fix` for automatic fixes.
- If you change anything the built Worker runs, also run `pnpm test:e2e`. This includes `apps/api/src/`, dashboard assets, `nitro.config.ts`, `vite.config.ts`, `wrangler.jsonc`, and runtime dependencies. The suite builds the Worker and runs the HTTP contract tests and real `turbo` builds against `wrangler dev` on port 8787. Stop your local preview first if it's using that port.
- If you change `wrangler.jsonc` or the OpenAPI spec, run `pnpm codegen` and commit the generated changes. CI runs `pnpm codegen:check`.
- If behavior or configuration changes, update the matching page in `apps/docs/content/` in the same change.

## Keep tests independent

Test this project's behavior. Rely on the documented behavior of Files SDK, Nitro, and the hosting platform.

The local Worker can retain artifacts between test runs. In `apps/api/tests/contract/`, interact only over HTTP and use random hashes. In `apps/api/e2e/`, give each test its own team.
