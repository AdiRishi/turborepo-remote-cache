import type { Session, Viewer } from '@turborepo-remote-cache/dashboard/contract';

import type { Identity, startIdentityProvider } from './identity-provider';

import { send } from './client';

export const ORIGIN = 'https://cache.example.com';

/** A browser with its own cookies, which sends requests the way the dashboard does. */
export const openTab = ({ origin: site = ORIGIN, transport = send } = {}) => {
  const cookies = new Map<string, string>();

  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('cookie', [...cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    const response = await transport(path, { ...init, headers, redirect: 'manual' });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ''] = cookie.split(';');
      const separator = pair.indexOf('=');
      const value = pair.slice(separator + 1);
      if (value === '' || /max-age=0/iu.test(cookie)) {
        cookies.delete(pair.slice(0, separator));
      } else {
        cookies.set(pair.slice(0, separator), value);
      }
    }
    return response;
  };

  /** Sends JSON the way the dashboard does. */
  const write = (method: string, path: string, body?: object, origin: string | null = site) =>
    request(path, {
      method,
      body: body && JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(origin === null ? {} : { origin }) },
    });

  const viewer = async (): Promise<Viewer | null> => {
    const response = await request('/api/session');
    if (!response.ok) {
      throw new Error(`The session request failed with ${response.status}`);
    }
    const session: Session = await response.json();
    return session.accounts ? session.viewer : null;
  };

  return { request, write, viewer };
};

/** A tab that signs in through the company's provider, and follows its redirects. */
export const openBrowser = (
  provider: Awaited<ReturnType<typeof startIdentityProvider>>,
  {
    tab: opened,
    ...options
  }: Parameters<typeof openTab>[0] & { tab?: ReturnType<typeof openTab> } = {},
) => {
  const tab = opened ?? openTab(options);
  const { request } = tab;

  /** Signs in and returns the address the browser ends on, which the page they came from can ask for. */
  const signIn = async (identity: Identity, next = '') => {
    provider.signsInAs(identity);
    const start = await request('/api/auth/sign-in', {
      method: 'POST',
      headers: { origin: options.origin ?? ORIGIN },
      body: new URLSearchParams({ next }),
    });
    const authorize = await fetch(start.headers.get('location') ?? '', { redirect: 'manual' });
    const callback = new URL(authorize.headers.get('location') ?? '');
    const end = await request(callback.pathname + callback.search);
    return new URL(end.headers.get('location') ?? '', options.origin ?? ORIGIN);
  };

  return { ...tab, signIn };
};
