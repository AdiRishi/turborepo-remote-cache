import { vi } from 'vitest';

import type { ActivityEntry, Person, ServerOverview, Session } from '../../contract';

import { team, weekOfStats } from '../fixtures';

const person = (id: string, name: string, role: Person['role']): Person => ({
  id,
  name,
  email: `${id}@acme.com`,
  role,
  signedIn: id !== 'sam',
  serverAdmin: id === 'jane',
});

const PEOPLE = [
  person('jane', 'Jane Okafor', 'admin'),
  person('mei', 'Mei Tanaka', 'reader'),
  person('sam', 'Sam Whitlock', 'writer'),
];

const at = Date.now();

const ACTIVITY: ActivityEntry[] = [
  {
    id: '3',
    at,
    actor: 'Jane Okafor',
    change: { kind: 'person-role-changed', subject: 'Sam Whitlock', role: 'writer' },
  },
  {
    id: '2',
    at,
    actor: 'Mei Tanaka',
    change: { kind: 'person-joined', subject: 'Mei Tanaka', role: 'reader' },
  },
  {
    id: '1',
    at,
    actor: 'Jane Okafor',
    change: { kind: 'organization-renamed', subject: 'Default', name: 'Acme Web' },
  },
];

const OVERVIEW: ServerOverview = {
  organizations: [
    { id: 'default', name: 'Acme Web', people: 3 },
    { id: 'mobile', name: 'Acme Mobile', people: 0 },
  ],
  people: [
    {
      id: 'mei',
      name: 'Mei Tanaka',
      email: 'mei@acme.com',
      organizations: ['Acme Web'],
      serverAdmin: false,
      blocked: false,
    },
    {
      id: 'sam',
      name: 'Sam Whitlock',
      email: 'sam@acme.com',
      organizations: ['Acme Web'],
      serverAdmin: false,
      blocked: true,
    },
  ],
  signIn: {
    provider: 'Okta',
    issuer: 'https://acme.okta.com',
    domains: ['acme.com'],
    admins: ['jane@acme.com'],
  },
};

/** Stands in for the server at the network. `changes` lists the writes the page sent. */
export const startAccountsServer = (
  session: Session,
  { refusal, stats = 200 }: { refusal?: string; stats?: number } = {},
) => {
  const changes: { method: string; path: string; body: unknown }[] = [];
  const reads = new Map<string, unknown>([
    ['/api/session', session],
    ['/api/server', OVERVIEW],
    ['/api/organizations/default/people', PEOPLE],
    ['/api/organizations/default/activity', ACTIVITY],
    ['/api/organizations/mobile/people', []],
    ['/stats?range=30d', weekOfStats([team('web', 3)])],
  ]);
  vi.stubGlobal('fetch', (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path.startsWith('/stats') && stats !== 200) {
      return Promise.resolve(Response.json({ message: 'Sign in first' }, { status: stats }));
    }
    if (method === 'GET') {
      return Promise.resolve(
        reads.has(path)
          ? Response.json(reads.get(path))
          : Response.json({ message: 'Not found' }, { status: 404 }),
      );
    }
    if (refusal !== undefined) {
      return Promise.resolve(Response.json({ message: refusal }, { status: 409 }));
    }
    const sent: unknown = typeof body === 'string' ? JSON.parse(body) : undefined;
    changes.push({ method, path, body: sent });
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  return changes;
};
