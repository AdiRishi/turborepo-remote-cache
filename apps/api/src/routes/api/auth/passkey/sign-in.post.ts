import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { passkeysOf } from '../../../../accounts/request';
import { readJsonBody } from '../../../../utils/http';

const Answer = v.object({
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

/** Signs in whoever the passkey belongs to. */
export default defineHandler(async (event) => {
  const { auth } = await passkeysOf(event);
  const { response } = await readJsonBody(event, Answer);
  return auth.api.verifyPasskeyAuthentication({
    headers: event.req.headers,
    body: { response },
    asResponse: true,
  });
});
