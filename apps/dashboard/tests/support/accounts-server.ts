import * as v from 'valibot';
import { vi } from 'vitest';

import type {
  ActivityEntry,
  CiRule,
  Invitation,
  Key,
  Passkey,
  PendingInvitation,
  Person,
  ServerOverview,
  Session,
} from '../../contract';

import { team, weekOfStats } from '../fixtures';

const person = (id: string, name: string, role: Person['role']): Person => ({
  id,
  name,
  account: `${id}@acme.com`,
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

export const OVERVIEW: ServerOverview = {
  organizations: [
    { id: 'default', name: 'Acme Web', people: 3 },
    { id: 'mobile', name: 'Acme Mobile', people: 0 },
  ],
  people: [
    {
      id: 'mei',
      name: 'Mei Tanaka',
      account: 'mei@acme.com',
      organizations: ['Acme Web'],
      serverAdmin: false,
      blocked: false,
    },
    {
      id: 'sam',
      name: 'Sam Whitlock',
      account: 'sam@acme.com',
      organizations: ['Acme Web'],
      serverAdmin: false,
      blocked: true,
    },
  ],
  signIn: {
    kind: 'company',
    provider: 'Okta',
    issuer: 'https://acme.okta.com',
    domains: ['acme.com'],
    admins: ['jane@acme.com'],
  },
};

const INVITATIONS: PendingInvitation[] = [
  { id: 'ines', name: 'Inés Duarte', role: 'writer', expiresAt: at + 5.5 * 86_400_000 },
];

const key = (id: string, more: Partial<Key>): Key => ({
  id,
  name: id,
  role: 'writer',
  hint: 'ab12',
  cleanup: false,
  owner: null,
  createdAt: at,
  expiresAt: null,
  lastUsedAt: null,
  ...more,
});

const KEYS: Key[] = [
  key('ci', { name: 'GitHub Actions' }),
  key('laptop', {
    name: 'Laptop',
    role: 'reader',
    owner: { id: 'mei', name: 'Mei Tanaka' },
    expiresAt: at + 29.5 * 86_400_000,
  }),
];

const CI_RULES: CiRule[] = [{ id: 'web', repository: 'acme/web', branch: 'main', role: 'writer' }];

const PASSKEYS: Passkey[] = [
  { id: 'phone', credentialId: 'cGhvbmU', name: 'iCloud Keychain', addedAt: at },
  { id: 'laptop', credentialId: 'bGFwdG9w', name: null, addedAt: at },
];

export const LINK = 'https://cache.example.com/join#secret-ticket';

/** Stands in for the server at the network. `changes` lists the writes the page sent. */
export const startAccountsServer = (
  session: Session,
  {
    refusal,
    stats = 200,
    tickets = {},
    overview = OVERVIEW,
    passkeyRefusal,
    ticketStatus = 404,
  }: {
    refusal?: string;
    stats?: number;
    tickets?: Record<string, Invitation>;
    overview?: ServerOverview;
    passkeyRefusal?: { code: string; message: string };
    /** 404 for tickets that don't work, or an error for all of them. */
    ticketStatus?: number;
  } = {},
) => {
  const changes: { method: string; path: string; body: unknown }[] = [];
  const reads = new Map<string, unknown>([
    ['/api/session', session],
    ['/api/server', overview],
    ['/api/organizations/default/people', PEOPLE],
    ['/api/organizations/default/activity', ACTIVITY],
    ['/api/organizations/default/invitations', INVITATIONS],
    ['/api/passkeys', PASSKEYS],
    ['/api/organizations/mobile/people', []],
    ['/stats?range=30d', weekOfStats([team('web', 3)])],
    ['/stats?range=30d&org=mobile', weekOfStats([team('phone', 1)])],
    ['/api/organizations/default/keys', KEYS],
    ['/api/organizations/default/ci-rules', CI_RULES],
    ['/api/keys?organization=mobile', []],
    ['/api/keys?organization=default', KEYS.filter(({ owner }) => owner?.id === 'mei')],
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
    if (path === '/api/auth/ticket') {
      const { ticket } = v.parse(v.object({ ticket: v.string() }), sent);
      return Promise.resolve(
        tickets[ticket] && ticketStatus === 404
          ? Response.json(tickets[ticket])
          : Response.json({ message: 'Used' }, { status: ticketStatus }),
      );
    }
    if (path === '/api/auth/passkey/sign-in-options') {
      return Promise.resolve(Response.json({ challenge: 'challenge' }));
    }
    if (path === '/api/auth/passkey/sign-in' && passkeyRefusal) {
      return Promise.resolve(Response.json(passkeyRefusal, { status: 403 }));
    }
    changes.push({ method, path, body: sent });
    return Promise.resolve(
      path.endsWith('/invitations') || path.endsWith('/keys')
        ? Response.json({ link: LINK, key: 'trc_secret-key' }, { status: 201 })
        : new Response(null, { status: 204 }),
    );
  });
  return changes;
};
