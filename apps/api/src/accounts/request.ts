import type { H3Event } from 'nitro';

import { HTTPError } from 'nitro';

import type { CompanyConfig, PersonalConfig } from '../utils/config';

import { usePersonalAuth } from './instances';
import { findPerson } from './people';
import { readServerAdmins } from './server-admins';

const guarded = <T>(value: T | undefined, name: string): T => {
  if (value === undefined) {
    throw new Error(`The accounts middleware did not set ${name} for this route`);
  }
  return value;
};

export const accountsOf = (event: H3Event) => guarded(event.context.accounts, 'accounts');
export const viewerOf = (event: H3Event) => guarded(event.context.viewer, 'viewer');
export const organizationOf = (event: H3Event) =>
  guarded(event.context.organization, 'organization');

/** The viewer's place in an organization that isn't in the path. */
export const membershipIn = (event: H3Event, organization: string) => {
  const membership = viewerOf(event).organizations.find(({ id }) => id === organization);
  if (!membership) {
    throw new HTTPError({ status: 403, message: 'You are not in this organization' });
  }
  return membership;
};

const configOf = <TConfig>(event: H3Event, config: TConfig | undefined) => {
  if (!config) {
    throw new HTTPError({ status: 404, message: 'This server uses another way to sign in' });
  }
  return { config, db: accountsOf(event).db };
};

/** The settings of a server whose people sign in through their company. Others don't have the route. */
export const companyOf = (event: H3Event) => {
  const { config } = accountsOf(event);
  return configOf<CompanyConfig>(event, config.kind === 'company' ? config : undefined);
};

/** The settings of a server whose people sign in with GitHub or a passkey. Others don't have the route. */
export const personalOf = (event: H3Event) => {
  const { config } = accountsOf(event);
  return configOf<PersonalConfig>(event, config.kind === 'personal' ? config : undefined);
};

/** What the passkey routes need. A server without passkeys doesn't have them. */
export const passkeysOf = async (event: H3Event) => {
  const { config, db } = personalOf(event);
  if (!config.passkeys) {
    throw new HTTPError({ status: 404, message: 'Passkeys are not turned on' });
  }
  return { config, db, auth: await usePersonalAuth(config, db) };
};

/** The answer depends on who asks, by their cookie or key, which a cache in front of the server can ignore. */
export const forbidCaching = (event: H3Event) => {
  event.res.headers.set('cache-control', 'no-store');
  event.res.errHeaders.set('cache-control', 'no-store');
};

/** Sends a browser back to the sign-in page, which says that something went wrong on the way. */
export const signInFailed = (error: unknown, search = new URLSearchParams()) => {
  console.error('[accounts] A sign-in failed', error);
  search.set('error', 'failed');
  return new Response(null, {
    status: 303,
    headers: { location: `/sign-in?${search.toString()}` },
  });
};

/** The approval page of `turbo login`, which is the only one that people come back to after they sign in. */
const LOGIN_PAGE = '/turborepo/token';

/**
 * Where a sign-in form asks to end, and where a refused one goes, so that another try ends there too. Any other
 * place would let a link send people away from this server.
 */
export const readDestination = (origin: string, form: Record<string, unknown>) => {
  const next = typeof form.next === 'string' ? URL.parse(form.next, origin) : null;
  if (next?.origin !== origin || next.pathname !== LOGIN_PAGE) {
    return { callbackURL: origin, errorCallbackURL: `${origin}/sign-in` };
  }
  const search = new URLSearchParams({ next: next.pathname + next.search });
  return { callbackURL: next.href, errorCallbackURL: `${origin}/sign-in?${search.toString()}` };
};

/** The fields of a form, or none when the request has no form. */
export const readForm = async (event: H3Event): Promise<Record<string, unknown>> => {
  const type = event.req.headers.get('content-type') ?? '';
  return type.includes('form') ? Object.fromEntries(await event.req.formData()) : {};
};

/** Sends the browser to the address where a provider signs people in, or back when there is none. */
export const leaveForProvider = async (
  { errorCallbackURL }: ReturnType<typeof readDestination>,
  start: () => Promise<{ headers: Headers; response: { url?: string | undefined } }>,
) => {
  try {
    const { headers, response } = await start();
    if (response.url === undefined) {
      throw new Error('The sign-in provider returned no address');
    }
    headers.set('location', response.url);
    return new Response(null, { status: 303, headers });
  } catch (error) {
    return signInFailed(error, new URL(errorCallbackURL).searchParams);
  }
};

/** The person in the path. Nobody can change their own access, or a server admin's. */
export const readOtherPerson = async (event: H3Event) => {
  const accounts = accountsOf(event);
  const person = await findPerson(
    accounts.db,
    organizationOf(event).id,
    event.context.params?.person ?? '',
  );
  if (!person) {
    throw new HTTPError({ status: 404, message: 'This person is not in the organization' });
  }
  if (person.id === viewerOf(event).id) {
    throw new HTTPError({ status: 400, message: "You can't change your own access" });
  }
  if ((await readServerAdmins(accounts))(person)) {
    throw new HTTPError({ status: 400, message: 'Server admins are admins of every organization' });
  }
  return person;
};
