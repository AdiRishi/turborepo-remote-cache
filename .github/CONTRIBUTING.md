# Contributing

Thanks for helping with Turborepo Remote Cache! Bug reports, documentation improvements, and code changes are all welcome.

## Run locally

You'll need Node.js 24 or later and the version of pnpm listed in [package.json](../package.json). You can run the entire project and its tests without a Cloudflare account.

If you use `TURBO_TOKEN` for another project, unset it in this shell first. The repository's [turbo.json](../turbo.json) points to the maintainer's cache.

```sh
git clone https://github.com/AdiRishi/turborepo-remote-cache.git
cd turborepo-remote-cache
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` starts the [server](../apps/api), [dashboard](../apps/dashboard), and [docs site](../apps/docs). To work on the docs alone, run `pnpm docs:dev`. To try the built Worker locally, run `pnpm build` followed by `pnpm preview`.

## Open a pull request

Keep the change focused, sign your commits, and explain what changed and why. If you change how the cache works, include a test and update the [docs](../apps/docs/content).

[CI](workflows/ci.yml) runs the full test suite on every pull request. You can also run it locally.

```sh
pnpm check && pnpm test:e2e
```

Use `pnpm lint:fix` to fix formatting and lint errors automatically.

See [AGENTS.md](../AGENTS.md) for project conventions. Follow the [Code of Conduct](CODE_OF_CONDUCT.md) and [report security issues privately](SECURITY.md).
