import { vi } from 'vitest';

export interface GitHubAccount {
  id: number;
  login: string;
  name?: string;
}

/** Stands in for github.com at the network. `authorize` signs an account in and returns the callback's path. */
export const stubGitHub = () => {
  const network = globalThis.fetch;
  const codes = new Map<string, GitHubAccount>();
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    switch (request.url) {
      case 'https://github.com/login/oauth/access_token': {
        const code = new URLSearchParams(await request.text()).get('code') ?? '';
        return Response.json({ access_token: code, token_type: 'bearer', scope: '' });
      }
      case 'https://api.github.com/user': {
        const code = request.headers.get('authorization')?.replace(/^Bearer /u, '') ?? '';
        const account = codes.get(code);
        return account
          ? Response.json({ name: null, email: null, avatar_url: 'x', ...account })
          : new Response(null, { status: 401 });
      }
      // The server doesn't ask for this permission.
      case 'https://api.github.com/user/emails': {
        return new Response(null, { status: 404 });
      }
      default: {
        return network(input, init);
      }
    }
  });
  return {
    authorize: (address: string, account: GitHubAccount) => {
      const url = new URL(address);
      const code = crypto.randomUUID();
      codes.set(code, account);
      const callback = new URL(url.searchParams.get('redirect_uri') ?? '');
      callback.search = new URLSearchParams({
        code,
        state: url.searchParams.get('state') ?? '',
      }).toString();
      return callback.pathname + callback.search;
    },
  };
};
