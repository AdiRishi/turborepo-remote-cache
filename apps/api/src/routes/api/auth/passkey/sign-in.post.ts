import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { passkeysOf } from '../../../../accounts/request';
import { TicketBody, withTicket } from '../../../../accounts/tickets';
import { readJsonBody } from '../../../../utils/http';

const Answer = v.object({
  ticket: v.optional(TicketBody.entries.ticket),
  response: v.looseObject({
    id: v.string(),
    rawId: v.string(),
    type: v.literal('public-key'),
    clientExtensionResults: v.looseObject({}),
    response: v.looseObject({
      clientDataJSON: v.string(),
      authenticatorData: v.string(),
      signature: v.string(),
    }),
  }),
});

/** Signs in whoever the passkey belongs to. Someone an admin invited back brings a ticket. */
export default defineHandler(async (event) => {
  const { auth } = await passkeysOf(event);
  const { response, ticket } = await readJsonBody(event, Answer);
  return auth.api.verifyPasskeyAuthentication({
    headers: ticket === undefined ? event.req.headers : withTicket(event.req.headers, ticket),
    body: { response },
    asResponse: true,
  });
});
