import type { Membership, Viewer } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler, HTTPError } from 'nitro';

import type { Accounts } from '../accounts/accounts';

import { useAccounts } from '../accounts/accounts';
import { forbidCaching } from '../accounts/request';
import { readViewer } from '../accounts/session';

declare module 'nitro/h3' {
  interface H3EventContext {
    /** Set on every `/api/` request once accounts are on. */
    accounts?: Accounts;
    /** The signed-in person, on every `/api/` request except the session and sign-in ones. */
    viewer?: Viewer;
    /** The organization in the path, on requests that only its admins may make. */
    organization?: Membership;
  }
}

const ORGANIZATION_PATH = /^\/api\/organizations\/(?<id>[^/]+)/u;

const forbidden = (message: string) => new HTTPError({ status: 403, message });

/** Refuses a person who may not use this path, and returns the organization it is about, if any. */
const authorize = (viewer: Viewer, pathname: string): Membership | undefined => {
  // Everyone manages their own passkeys and keys, and the handlers only touch theirs.
  if (/^\/api\/(?:passkeys|keys)(?:\/|$)/u.test(pathname)) {
    return undefined;
  }
  const id = ORGANIZATION_PATH.exec(pathname)?.groups?.id;
  if (id === undefined) {
    if (viewer.serverAdmin) {
      return undefined;
    }
    throw forbidden('Only a server admin can do this');
  }
  const organization = viewer.organizations.find((candidate) => candidate.id === id);
  if (organization?.role !== 'admin') {
    throw forbidden('Only an admin of this organization can do this');
  }
  return organization;
};

/**
 * Guards the dashboard's API. People sign in with a cookie, which never works on `/v8/` or `/internal/`.
 * Every path under `/api/organizations/<id>` needs an admin of that organization, `/api/passkeys` and
 * `/api/keys` need anyone who is signed in, and the rest need a server admin. `/stats` checks for itself,
 * because it is public until accounts are on.
 */
export default defineHandler(async (event) => {
  const { pathname } = event.url;
  if (!pathname.startsWith('/api/')) {
    return;
  }
  forbidCaching(event);
  const accounts = await useAccounts(event);
  event.context.accounts = accounts;
  if (pathname === '/api/session') {
    return;
  }
  if (!accounts) {
    throw new HTTPError({ status: 404, message: 'Accounts are not turned on' });
  }
  // Browsers send the cookie with requests that other sites start, but they can't fake the origin.
  const reads = event.req.method === 'GET' || event.req.method === 'HEAD';
  if (!reads && event.req.headers.get('origin') !== accounts.config.origin) {
    throw forbidden('This request came from another site');
  }
  if (pathname.startsWith('/api/auth/')) {
    return;
  }

  const viewer = await readViewer(event, accounts);
  if (!viewer) {
    throw new HTTPError({ status: 401, message: 'Sign in first' });
  }
  event.context.viewer = viewer;
  event.context.organization = authorize(viewer, pathname);
});
