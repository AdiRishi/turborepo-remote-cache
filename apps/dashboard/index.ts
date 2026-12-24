import { join } from 'node:path';

/** The built dashboard: an `index.html` shell and its hashed assets. */
export const clientDir = join(import.meta.dirname, 'dist/client');

/** The dashboard's pages other than its root. The server answers each of them with the same `index.html`. */
export const DASHBOARD_PAGES = [
  '/sign-in',
  '/join',
  '/keys',
  '/people',
  '/activity',
  '/passkeys',
  '/server',
] as const;
