import type { Invitation } from '@turborepo-remote-cache/dashboard/contract';

import type { GitHubAccount, stubGitHub } from './github';

import { openAuthenticator } from './authenticator';
import { openTab, ORIGIN } from './browser';

/** A device on a personal server: a browser, and the password manager that keeps its passkeys. */
export const openDevice = ({
  origin = ORIGIN,
  authenticator = openAuthenticator(origin),
  tab: opened,
  ...options
}: Parameters<typeof openTab>[0] & {
  authenticator?: ReturnType<typeof openAuthenticator>;
  tab?: ReturnType<typeof openTab>;
} = {}) => {
  const tab = opened ?? openTab({ origin, ...options });

  const ceremony = async (
    path: string,
    answer: 'create' | 'get',
    { body = {}, ...rest }: { body?: object | undefined; ticket?: string | undefined } = {},
  ) => {
    const started = await tab.write('POST', `/api/auth/passkey/${path}-options`, body);
    if (!started.ok) {
      return started;
    }
    const response = authenticator[answer](await started.json());
    return tab.write('POST', `/api/auth/passkey/${path}`, { response, ...rest });
  };

  return {
    ...tab,
    authenticator,
    /** Creates a passkey: a first one with a ticket, or another one for whoever is signed in. */
    createPasskey: (join?: { ticket: string; name: string }) =>
      ceremony('register', 'create', { body: join }),
    /** Signs in, and joins with a ticket on the way when there is one. */
    usePasskey: (ticket?: string) => ceremony('sign-in', 'get', { ticket }),
    describe: async (ticket: string): Promise<Invitation | undefined> => {
      const response = await tab.write('POST', '/api/auth/ticket', { ticket });
      return response.ok ? response.json() : undefined;
    },
    /** Signs in through GitHub, and returns the address the browser ends on. */
    useGitHub: async (
      github: ReturnType<typeof stubGitHub>,
      account: GitHubAccount,
      ticket = '',
    ) => {
      const start = await tab.request('/api/auth/github', {
        method: 'POST',
        body: new URLSearchParams({ ticket }),
        headers: { origin },
      });
      const callback = github.authorize(start.headers.get('location') ?? '', account);
      const end = await tab.request(callback);
      return new URL(end.headers.get('location') ?? '', origin);
    },
  };
};
