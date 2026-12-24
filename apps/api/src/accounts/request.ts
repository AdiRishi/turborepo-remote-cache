import type { H3Event } from 'nitro';

import { HTTPError } from 'nitro';

import { findPerson } from './people';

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

/** The answer depends on the session cookie, which a cache between the server and the browser ignores. */
export const forbidCaching = (event: H3Event) => {
  event.res.headers.set('cache-control', 'no-store');
  event.res.errHeaders.set('cache-control', 'no-store');
};

/** Sends a browser back to the sign-in page, which says that something went wrong on the way. */
export const signInFailed = (error: unknown) => {
  console.error('[accounts] A sign-in failed', error);
  return new Response(null, { status: 303, headers: { location: '/sign-in?error=failed' } });
};

/** The person in the path. Nobody can change their own access, or a server admin's. */
export const readOtherPerson = async (event: H3Event) => {
  const { config, db } = accountsOf(event);
  const person = await findPerson(db, organizationOf(event).id, event.context.params?.person ?? '');
  if (!person) {
    throw new HTTPError({ status: 404, message: 'This person is not in the organization' });
  }
  if (person.id === viewerOf(event).id) {
    throw new HTTPError({ status: 400, message: "You can't change your own access" });
  }
  if (config.adminEmails.includes(person.email)) {
    throw new HTTPError({ status: 400, message: 'Server admins are set in ADMIN_EMAILS' });
  }
  return person;
};
