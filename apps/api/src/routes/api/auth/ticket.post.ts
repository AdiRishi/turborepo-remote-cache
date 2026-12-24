import type { Invitation } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler, HTTPError } from 'nitro';

import { personalOf } from '../../../accounts/request';
import { findTicket, hashTicket, TicketBody } from '../../../accounts/tickets';
import { readJsonBody } from '../../../utils/http';

/** Says what a ticket is for. It is in the body, so it never ends up in a log of addresses. */
export default defineHandler(async (event): Promise<Invitation> => {
  const { config, db } = personalOf(event);
  const { ticket } = await readJsonBody(event, TicketBody);
  const found = await findTicket(config, db, hashTicket(ticket));
  if (!found) {
    throw new HTTPError({ status: 404, message: 'This has been used already, or has expired' });
  }
  return found;
});
