import { defineHandler } from 'nitro';

import html from '#dashboard-shell';

/** Serves the dashboard at the addresses of its other pages, which the browser's router then opens. */
export default defineHandler(
  () =>
    new Response(html, {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
    }),
);
