---
'@turborepo-remote-cache/api': minor
---

**Accounts.** Give each person and pipeline a key of their own, and revoke one without changing everyone else's token. Accounts are off until you turn them on, and a server that only uses `TURBO_TOKEN` keeps working as it does today.

- People sign in to the dashboard with your company's OpenID Connect provider, or with GitHub or a passkey on a personal server. The dashboard and `/stats` stop being public.
- `turbo login` gives a machine a key of its owner. Admins make keys for CI, and a key stops when its owner is removed or blocked.
- Jobs on GitHub Actions can use the cache without a stored key, through the new `AdiRishi/turborepo-remote-cache/github-action`.
- Admins choose who reads, writes, and manages people. Organizations each have their own artifacts and stats, and an activity log shows who changed access.

When you turn accounts on, `TURBO_TOKEN` and `TURBO_READ_TOKEN` become keys of the first organization, so no machine stops working. Accounts keep people and keys in the stats database, and builds need it from then on. Read the [accounts guide](https://turborepo-remote-cache.dev/accounts) first.

Two settings are new for every server. `TURBO_READ_TOKEN` can read artifacts and store none, and `CLEANUP_TOKEN` can only run cleanup.
