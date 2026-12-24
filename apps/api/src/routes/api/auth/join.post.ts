import { defineHandler, HTTPError } from 'nitro';

import { accountsOf, personalOf } from '../../../accounts/request';
import { readViewer } from '../../../accounts/session';
import { hashTicket, redeemTicket, TicketBody } from '../../../accounts/tickets';
import { readJsonBody } from '../../../utils/http';

/** Uses a ticket for someone who is signed in already. */
export default defineHandler(async (event) => {
  const { config, db } = personalOf(event);
  const { ticket } = await readJsonBody(event, TicketBody);
  const viewer = await readViewer(event, accountsOf(event));
  if (!viewer) {
    throw new HTTPError({ status: 401, message: 'Sign in first' });
  }
  if (!(await redeemTicket(config, db, hashTicket(ticket), viewer))) {
    throw new HTTPError({
      status: 409,
      message: 'It was used already, it has expired, or you are in this organization already',
    });
  }
  return new Response(null, { status: 204 });
});
