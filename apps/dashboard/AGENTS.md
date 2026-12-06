# AGENTS.md

The components are built on [ui-sdk](https://ui-sdk.dev). The files in `src/components/ui/` come from shadcn's `ui-sdk-nova` style: add one with `pnpm dlx shadcn@latest add <name>` from this folder, and don't hand-edit them beyond what the page needs. Before you change a component, read `node_modules/@ui-sdk/react/docs/llms.txt` and the page for each component you touch. Name every control: `tests/dashboard.test.tsx` checks that an agent can find each one.

The README's GIF shows these components, recorded from the docs' `LiveCache` island. After a change to how they look, run `pnpm --filter @turborepo-remote-cache/docs record` from the repository root and commit the new `.github/assets/live-cache.gif`. The script needs ffmpeg.
