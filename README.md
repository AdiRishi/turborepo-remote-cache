<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/docs/public/brand/lockup-on-dark.svg">
  <img src="apps/docs/public/brand/lockup-on-light.svg" alt="Turborepo Remote Cache" width="360">
</picture>

<br>
<br>

[![CI](https://github.com/AdiRishi/turborepo-remote-cache/actions/workflows/ci.yml/badge.svg)](https://github.com/AdiRishi/turborepo-remote-cache/actions/workflows/ci.yml) [![Coverage Status](https://coveralls.io/repos/github/AdiRishi/turborepo-remote-cache/badge.svg)](https://coveralls.io/github/AdiRishi/turborepo-remote-cache) ![GitHub License](https://img.shields.io/github/license/AdiRishi/turborepo-remote-cache) [![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](.github/CONTRIBUTING.md)

<a href="https://turborepo-remote-cache.dev" target="_blank">
  <img src="https://img.shields.io/badge/Visit-Developer%20Docs-%230572BE?style=for-the-badge&logo=readthedocs&logoColor=white" alt="Visit Developer Docs">
</a>

</div>

<br>

Already built that package on your laptop? Let CI reuse the result.

This open-source server lets you host your own [Turborepo remote cache](https://turborepo.dev/docs/core-concepts/remote-caching). By default, it runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/) and stores task outputs and logs in [R2](https://turborepo-remote-cache.dev/storage/r2).

![A laptop builds three packages. CI restores all three from the remote cache in 1.2 seconds. The dashboard shows 3 minutes and 53 seconds of task time saved.](.github/assets/live-cache.gif)

When a teammate checks out your branch, `turbo` can restore the outputs and replay the logs for every cached task whose inputs still match. The same goes for a fresh CI runner or a coding agent in a new worktree.

## 🤔 Why self-host?

- **Use the CLI you already have.** The server implements the [Turborepo Remote Cache API](https://turborepo-remote-cache.dev/api). You can connect without a Vercel account, a plugin, or `turbo login`.
- **Start on Cloudflare's free tier.** [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) includes 100,000 requests a day. [R2](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-months of free storage and charges no egress fees.
- **See what the cache saves.** Open the [dashboard](https://turborepo-remote-cache.dev/dashboard) to compare local and remote hits, see how much task time you saved, and track storage use.
- **Choose your storage.** Use R2, [Workers KV](https://turborepo-remote-cache.dev/storage/kv), an [S3-compatible bucket](https://turborepo-remote-cache.dev/storage/s3), or a [custom Files SDK adapter](https://turborepo-remote-cache.dev/storage/custom-adapter).

The same server also runs on [Node.js, Bun, Deno, Vercel, Netlify, and AWS Lambda](https://turborepo-remote-cache.dev/deploy).

## ⚡️ Quick start

### 1. Deploy the cache

Enable **R2 Object Storage** in your [Cloudflare account](https://dash.cloudflare.com/). Generate a token and save it in your password manager. You'll use it for both the server and your project.

```sh
openssl rand -hex 32
```

The deploy button copies this repository to your GitHub or GitLab account and deploys a Worker with an R2 bucket and a D1 database for the dashboard.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/AdiRishi/turborepo-remote-cache)

Copy the Worker URL. In the Worker's **Settings** > **Variables and Secrets**, add your token as a secret named `TURBO_TOKEN`.

<details>
<summary>Deploy with the CLI instead</summary>

Use Node.js 24 or later and the pnpm version in [package.json](package.json). The server repository points to the maintainer's cache. Run the build in a shell without `TURBO_TOKEN` set.

```sh
git clone https://github.com/AdiRishi/turborepo-remote-cache.git
cd turborepo-remote-cache
pnpm install --frozen-lockfile
pnpm build
pnpm run deploy
pnpm --filter @turborepo-remote-cache/api exec wrangler secret put TURBO_TOKEN
```

[Wrangler](https://turborepo-remote-cache.dev/deploy/cloudflare#deploy-with-wrangler-cli) prompts you to sign in if needed and prints the Worker URL. Copy the URL and paste the token you generated when prompted for the secret.

</details>

### 2. Connect your project

Switch to the project you want to build. Add `remoteCache` to its root `turbo.json` alongside your existing tasks. Use your Worker URL without a trailing slash or `/v8`. Choose a team name to share across machines.

```json
{
    "remoteCache": {
        "apiUrl": "https://turborepo-remote-cache.<your-subdomain>.workers.dev",
        "teamSlug": "my-team"
    }
}
```

Commit the URL and team name. In your shell, export the same token you saved on the Worker.

```sh
export TURBO_TOKEN='<your-token>'
```

### 3. See a remote hit

Run the same task twice without changing its inputs. The `--cache=remote:rw` flag skips the local cache, so you can try this on one machine. Replace `build` with another cacheable task if needed.

```sh
npm exec -- turbo run build --cache=remote:rw
npm exec -- turbo run build --cache=remote:rw
```

On an empty cache, the first run builds and uploads the result. Look for `cache hit` on the second run.

```text
build: cache hit, replaying logs cb1f8bcec33674a3

 Tasks:    1 successful, 1 total
Cached:    1 cached, 1 total
  Time:    20ms >>> FULL TURBO
```

That's it! For everyday builds, drop the flag so `turbo` can check the local cache first.

For the full walkthrough, see the [quickstart](https://turborepo-remote-cache.dev/get-started). If the second run still misses, [check the task hash and upload](https://turborepo-remote-cache.dev/troubleshooting#builds-keep-missing).

## Share the cache with your team

[Connect your teammates and CI](https://turborepo-remote-cache.dev/connect-turbo) using the same URL, team name, and token.

- Anyone with `TURBO_TOKEN` can read and write every team's artifacts. [Enable artifact signing](https://turborepo-remote-cache.dev/sign-artifacts) so `turbo` verifies downloads with a separate key.
- The dashboard at `/` and its data at `/stats` are public by default. [Restrict access to both](https://turborepo-remote-cache.dev/dashboard#restrict-access) to keep team names and usage private.
- [Update your deployment](https://turborepo-remote-cache.dev/update) to pick up new releases. Your copy doesn't pull in upstream changes automatically.

## 🤝 Contributing

Found a bug or a confusing step? [Open an issue](https://github.com/AdiRishi/turborepo-remote-cache/issues/new/choose) or [run the project locally](.github/CONTRIBUTING.md). You can run the full test suite without a Cloudflare account.

Turborepo Remote Cache is an independent, [MIT-licensed](LICENSE) project. It is not affiliated with Vercel or Cloudflare.

---

<div align="center">

Made with ❤️

</div>
