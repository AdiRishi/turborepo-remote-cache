import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import type { PasskeyContext } from '../../../../accounts/personal-passkeys';

import { accountsOf, passkeysOf } from '../../../../accounts/request';
import { readViewer } from '../../../../accounts/session';
import { findTicket, hashTicket, PersonName, TicketBody } from '../../../../accounts/tickets';
import { readJsonBody } from '../../../../utils/http';

const Request = v.union([
  v.object({ ...TicketBody.entries, name: PersonName }),
  // Someone who is signed in adds another passkey.
  v.strictObject({}),
]);

/** Starts creating a passkey, for someone who joins with a ticket or for the viewer. */
export default defineHandler(async (event) => {
  const { config, db, auth } = await passkeysOf(event);
  const body = await readJsonBody(event, Request);
  const viewer = await readViewer(event, accountsOf(event));
  if ('ticket' in body === (viewer !== undefined)) {
    throw new HTTPError(
      viewer
        ? { status: 409, message: 'You are signed in already' }
        : { status: 401, message: 'Sign in first' },
    );
  }
  const { headers } = event.req;
  if (!('ticket' in body)) {
    return auth.api.generatePasskeyRegistrationOptions({
      headers,
      query: { name: viewer?.name },
      asResponse: true,
    });
  }
  const ticket = hashTicket(body.ticket);
  if (!(await findTicket(config, db, ticket))) {
    throw new HTTPError({ status: 404, message: 'This has been used already, or has expired' });
  }
  // The browser may still have a session from when the server used company sign-in. Better Auth would give the
  // passkey to that person.
  await auth.api.signOut({ headers });
  const context: v.InferOutput<typeof PasskeyContext> = { ticket, name: body.name };
  return auth.api.generatePasskeyRegistrationOptions({
    headers,
    query: { context: JSON.stringify(context), name: body.name },
    asResponse: true,
  });
});
