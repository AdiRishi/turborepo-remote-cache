import type { QueryClient } from '@tanstack/react-query';

import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { redirect, useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';
import * as v from 'valibot';

import { toast } from '@/components/ui/toast';

import type { Invitation, KeyRole, Membership, Role, Session, Viewer } from '../../contract';

import { KEY_DAYS } from '../../contract';
import {
  ActivitySchema,
  CiRulesSchema,
  InvitationSchema,
  KeysSchema,
  PasskeysSchema,
  PendingInvitationsSchema,
  PeopleSchema,
  ServerSchema,
  SessionSchema,
} from './accounts-schema';

export const ROLE_OPTIONS = [
  { value: 'reader', label: 'reader', description: 'Downloads cached results' },
  { value: 'writer', label: 'writer', description: 'Downloads and uploads cached results' },
  { value: 'admin', label: 'admin', description: 'Also manages people' },
] as const satisfies readonly { value: Role; label: string; description: string }[];

/** What a key can do. Admins manage people in the dashboard, which a key doesn't open. */
export const KEY_ROLE_OPTIONS = [ROLE_OPTIONS[0], ROLE_OPTIONS[1]] as const;

export const KEY_LIFETIMES = KEY_DAYS.map((days) => ({
  value: String(days),
  label: `${days} days`,
}));

export const articleFor = (role: Role) => (role === 'admin' ? 'an' : 'a');

/** The search parameter that every signed-in page keeps, so a link opens the organization it shows. */
export const OrganizationSearch = v.object({
  org: v.fallback(v.optional(v.string()), undefined),
});

/** A request the server refused, with its reason and the code that names it. */
export class RefusedError extends Error {
  override name = 'RefusedError';
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const readProblem = async (response: Response) => {
  const body: unknown = await response.json().catch(() => undefined);
  return v.is(v.object({ message: v.string(), code: v.optional(v.string()) }), body)
    ? new RefusedError(response.status, body.message, body.code)
    : new RefusedError(
        response.status,
        `The server answered ${response.status} ${response.statusText}`.trim(),
      );
};

export const request = async (path: string, init?: RequestInit) => {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw await readProblem(response);
  }
  return response;
};

export const postJson = (path: string, body: object) =>
  request(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });

const readQuery = <TSchema extends v.GenericSchema>(path: string, schema: TSchema) =>
  queryOptions({
    queryKey: ['accounts', path],
    queryFn: async ({ signal }): Promise<v.InferOutput<TSchema>> =>
      v.parse(schema, await (await request(path, { signal })).json()),
  });

export const sessionQuery = queryOptions({
  queryKey: ['accounts', '/api/session'],
  queryFn: async ({ signal }): Promise<Session> => {
    const response = await fetch('/api/session', { signal });
    // A host that serves these pages apart from the server may not forward `/api/` to it, and answers itself.
    const json = response.headers.get('content-type')?.includes('application/json') ?? false;
    if (response.status === 404 || !json) {
      return { accounts: false };
    }
    if (!response.ok) {
      throw await readProblem(response);
    }
    return v.parse(SessionSchema, await response.json());
  },
});
export const serverQuery = readQuery('/api/server', ServerSchema);
export const organizationPath = (id: string) => `/api/organizations/${encodeURIComponent(id)}`;
export const peopleQuery = (id: string) =>
  readQuery(`${organizationPath(id)}/people`, PeopleSchema);
export const activityQuery = (id: string) =>
  readQuery(`${organizationPath(id)}/activity`, ActivitySchema);

export const invitationsQuery = (id: string) =>
  readQuery(`${organizationPath(id)}/invitations`, PendingInvitationsSchema);
/** The keys someone can manage: all of an organization's for its admins, and otherwise their own in it. */
export const keysQuery = ({ id, role }: Membership) =>
  readQuery(
    role === 'admin'
      ? `${organizationPath(id)}/keys`
      : `/api/keys?organization=${encodeURIComponent(id)}`,
    KeysSchema,
  );

/** The repositories whose workflows may use an organization's cache. */
export const ciRulesQuery = (id: string) =>
  readQuery(`${organizationPath(id)}/ci-rules`, CiRulesSchema);

export const passkeysQuery = readQuery('/api/passkeys', PasskeysSchema);

/** What an invitation link or the setup code is for, or `null` when it doesn't work. */
export const readTicket = async (ticket: string): Promise<Invitation | null> => {
  try {
    return v.parse(InvitationSchema, await (await postJson('/api/auth/ticket', { ticket })).json());
  } catch (error) {
    if (error instanceof RefusedError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
};

/** Creates an invitation, and returns the link to send. */
export const createInvitation = async (
  organization: string,
  invitation: { name: string; role: Role },
) => {
  const response = await postJson(`${organizationPath(organization)}/invitations`, invitation);
  return v.parse(v.object({ link: v.string() }), await response.json()).link;
};

/** Creates a key for the viewer, or one that belongs to the organization, and returns it. */
export const createKey = async (
  organization: string,
  {
    shared,
    ...key
  }: { shared: boolean; name: string; role: KeyRole; days: (typeof KEY_DAYS)[number] | null },
) => {
  const response = shared
    ? await postJson(`${organizationPath(organization)}/keys`, key)
    : await postJson('/api/keys', { organization, ...key });
  return v.parse(v.object({ key: v.string() }), await response.json()).key;
};

interface Change {
  method: 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: object;
  /** What the notice says once the server has made the change. */
  done: string;
}

/** Asks the server again who is looking and what they can see, and moves them if they can't see this page. */
export const useReloadAccounts = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['accounts'] });
    // The header shows the person and their organizations from the page's loader.
    await router.invalidate();
  }, [queryClient, router]);
};

/** Sends a change, then refreshes everything it could have altered. A refusal shows the server's reason. */
export const useChange = () => {
  const reloadAccounts = useReloadAccounts();
  return useMutation({
    mutationFn: ({ method, path, body }: Change) =>
      request(path, {
        method,
        body: body && JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
      }),
    onSuccess: async (_response, { done }) => {
      toast.success(done);
      await reloadAccounts();
    },
    onError: (error) => {
      toast.error("That didn't work", { description: error.message });
    },
  });
};

/** Ends the session, then loads the sign-in page afresh so nothing of this person's stays in memory. */
export const signOut = async () => {
  try {
    await request('/api/auth/sign-out', { method: 'POST' });
    window.location.assign('/sign-in');
  } catch (error) {
    toast.error("You're still signed in", {
      description: error instanceof Error ? error.message : undefined,
    });
  }
};

const loadSession = (queryClient: QueryClient) =>
  queryClient.query({ ...sessionQuery, staleTime: 30_000 });

/** Where people come back to after they sign in. Only `turbo login` needs one, so nothing else is accepted. */
export const Destination = v.pipe(v.string(), v.startsWith('/turborepo/token?'));

/** The signed-in person, or `null` when the server has no accounts. Sends everyone else to sign in. */
export const loadViewer = async (
  queryClient: QueryClient,
  next?: string,
): Promise<Viewer | null> => {
  const session = await loadSession(queryClient);
  if (!session.accounts) {
    return null;
  }
  if (!session.viewer) {
    throw redirect({ to: '/sign-in', search: { next } });
  }
  return session.viewer;
};

/** The organization in the address, or the person's first one. */
export const currentOrganization = (viewer: Viewer, org: string | undefined) =>
  viewer.organizations.find(({ id }) => id === org) ?? viewer.organizations[0];

/** Loads a page that only an organization's admins can open, and sends everyone else to the dashboard. */
export const loadAdminOrganization = async (
  queryClient: QueryClient,
  org: string | undefined,
): Promise<{ viewer: Viewer; organization: Membership; invites: boolean }> => {
  const viewer = await loadViewer(queryClient);
  const organization = viewer && currentOrganization(viewer, org);
  if (!viewer || organization?.role !== 'admin') {
    throw redirect({ to: '/', search: { org } });
  }
  const session = await loadSession(queryClient);
  // A personal server invites people with a link, and a company's adds them by email.
  const invites = session.accounts && session.signIn.kind === 'personal';
  return { viewer, organization, invites };
};
