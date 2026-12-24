import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { usePersonalAuth } from '../../../accounts/instances';
import { leaveForProvider, personalOf, readDestination, readForm } from '../../../accounts/request';
import { hashTicket } from '../../../accounts/tickets';
import { parseInput } from '../../../utils/http';

const Form = v.object({ ticket: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(200)), '') });

/** Sends the browser to GitHub. A ticket goes along in Better Auth's state, and comes back with the callback. */
export default defineHandler(async (event) => {
  const { config, db } = personalOf(event);
  if (!config.github) {
    throw new HTTPError({ status: 404, message: 'GitHub sign-in is not turned on' });
  }
  const form = await readForm(event);
  const { ticket } = parseInput(Form, form);
  const destination = readDestination(config.origin, form);
  return leaveForProvider(destination, async () => {
    const auth = await usePersonalAuth(config, db);
    return auth.api.signInSocial({
      body: {
        provider: 'github',
        ...destination,
        additionalData: ticket === '' ? {} : { ticket: hashTicket(ticket) },
      },
      headers: event.req.headers,
      returnHeaders: true,
    });
  });
});
