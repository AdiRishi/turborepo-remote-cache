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

Turborepo Remote Cache is an open-source [remote cache server](https://turborepo.dev/docs/core-concepts/remote-caching) you host yourself. By default, it runs on **Cloudflare Workers** and stores your builds in **R2**.

![A laptop builds three packages. CI restores all three from the remote cache in 1.2 seconds. The dashboard shows 3 minutes and 53 seconds of task time saved.](.github/assets/live-cache.gif)

When a teammate checks out your branch, `turbo` can restore the outputs and replay the logs for every cached task whose inputs still match. The same goes for a fresh CI runner or a coding agent in a new worktree.

## 🤔 Why self-host?

- **Use the CLI you already have.** The server implements the [Turborepo Remote Cache API](https://turborepo-remote-cache.dev/api). You can connect without a Vercel account, a plugin, or `turbo login`.
- **Start on Cloudflare's free tier.** [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) includes 100,000 requests a day. [R2](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-months of free storage and charges no egress fees.
- **See what the cache saves.** Open the [dashboard](https://turborepo-remote-cache.dev/dashboard) to compare local and remote hits, see how much task time you saved, and track storage use.

Already have a bucket or a server? [Compare storage options](https://turborepo-remote-cache.dev/storage) or [deploy on Node.js, Bun, Deno, Vercel, Netlify, or AWS Lambda](https://turborepo-remote-cache.dev/deploy).

## ⚡️ Quick start

### 1. Deploy the cache

Enable **R2 Object Storage** in your [Cloudflare account](https://dash.cloudflare.com/), then use the button below. Prefer the terminal? [Deploy with Wrangler](https://turborepo-remote-cache.dev/deploy/cloudflare#deploy-with-wrangler-cli).

Cloudflare copies this repository to your GitHub or GitLab account and deploys a Worker with an R2 bucket and a D1 database for the dashboard.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/AdiRishi/turborepo-remote-cache)

Copy the Worker URL. Generate a token and save it in your password manager.

```sh
openssl rand -hex 32
```

In the Worker's **Settings** > **Variables and Secrets**, add the token as a secret named `TURBO_TOKEN`.

### 2. Connect your project

Switch to your Turborepo project. Add `remoteCache` to its root `turbo.json`, keeping your existing tasks. Replace the example URL with your Worker URL and choose a team name.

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

Run a cacheable task twice without changing its inputs. If your project doesn't have a `build` task, use one it does cache. These commands skip the local cache, so you can try this on one machine.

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

Still seeing misses? [Check the task hash and upload](https://turborepo-remote-cache.dev/troubleshooting#builds-keep-missing).

## Share the cache with your team

[Connect your teammates and CI](https://turborepo-remote-cache.dev/connect-turbo) using the same URL, team name, and token.

- Anyone with `TURBO_TOKEN` can read and write every team's artifacts. [Enable artifact signing](https://turborepo-remote-cache.dev/sign-artifacts) so `turbo` verifies downloads with a separate key.
- The dashboard at `/` and its data at `/stats` are public by default. [Restrict access to both](https://turborepo-remote-cache.dev/dashboard#restrict-access) to keep team names and usage private.
- Your copy stays on the version you deploy. [Follow the update guide](https://turborepo-remote-cache.dev/update) to bring in new releases.

## 🤝 Contributing

Found a bug or a confusing step? [Open an issue](https://github.com/AdiRishi/turborepo-remote-cache/issues/new/choose) or [run the project locally](.github/CONTRIBUTING.md). You can run the full test suite without a Cloudflare account.

Turborepo Remote Cache is an independent, [MIT-licensed](LICENSE) project. It is not affiliated with Vercel or Cloudflare.

---

<div align="center">

Made with ❤️

</div>
