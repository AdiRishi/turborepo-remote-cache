import { clientDir, DASHBOARD_PAGES } from '@turborepo-remote-cache/dashboard';
import { defineConfig } from 'nitro';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export default defineConfig({
  serverDir: './src',
  defaultPreset: 'cloudflare_module',
  compatibilityDate: '2026-12-25',
  errorHandler: './src/error.ts',
  // The dashboard's build, served at the root. Run `pnpm build` at the repository root to build it first.
  publicAssets: [{ dir: clientDir }],
  handlers: DASHBOARD_PAGES.map((route) => ({ route, method: 'GET', handler: './src/shell.ts' })),
  virtual: {
    // Tests load the server without building the dashboard first.
    '#dashboard-shell': () => {
      const shell = join(clientDir, 'index.html');
      return `export default ${JSON.stringify(existsSync(shell) ? readFileSync(shell, 'utf8') : '')}`;
    },
  },
  noExternals: true,
  // Workers refuses to start when its entry exports anything but handlers, and by default the bundler may
  // export code there that other chunks share.
  rolldownConfig: { preserveEntrySignatures: 'strict' },
  // Wrangler uploads the maps, so Cloudflare shows stack traces at the source lines.
  sourcemap: true,
  tracingChannel: true,
  experimental: {
    database: true,
    tasks: true,
  },
  scheduledTasks: {
    '0 3 * * *': ['cache:delete-expired'],
  },
  modules: [
    // Nitro gives Node.js presets a SQLite database and other presets none, so Cloudflare builds use D1.
    (nitro) => {
      if (nitro.options.preset.startsWith('cloudflare')) {
        // `database` is undefined until configured, and a configured `default` wins.
        nitro.options.database = Object.assign(
          { default: { connector: 'cloudflare-d1', options: { bindingName: 'STATS_DB' } } },
          nitro.options.database,
        );
        // Workers tracing already records each D1 query, with its SQL.
        if (nitro.options.tracingChannel) {
          nitro.options.tracingChannel.db0 = false;
        }
      }
    },
  ],
});
