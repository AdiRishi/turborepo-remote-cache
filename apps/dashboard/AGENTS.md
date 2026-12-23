# Dashboard

## Change a component

The dashboard uses [ui-sdk](https://ui-sdk.dev). Paths below are relative to `apps/dashboard/` unless stated otherwise.

- Before editing a component, read `node_modules/@ui-sdk/react/docs/llms.txt` and the documentation for each component you touch.
- Add components to `src/components/ui/` with `pnpm dlx shadcn@latest add <name>` from this directory. Keep the generated `ui-sdk-nova` files close to their originals. Edit them only as needed for the dashboard.
- When the registry has no version of a component, such as the segmented control or the meter, style ui-sdk's parts in `src/components/ui/` too. Feature components import from there.
- Give every control an accessible name. `tests/dashboard.test.tsx` checks that agents can find the controls.

## Update the README recording

If you change how the dashboard looks, record the docs site's `LiveCache` demo again. The recording script needs ffmpeg on your PATH and starts its own server on port 4321. Run it from the repository root.

```sh
pnpm --filter @turborepo-remote-cache/docs record
```

Review the recording at `.github/assets/live-cache.gif` in the repository root and commit it with the visual change.
