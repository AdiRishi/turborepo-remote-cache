import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { accountsOf, passkeysOf } from '../../../../accounts/request';
import { readViewer } from '../../../../accounts/session';
import { readJsonBody } from '../../../../utils/http';

/** Stores a passkey the browser created. Someone who just joined is signed in with it. */
export default defineHandler(async (event) => {
  const { auth } = await passkeysOf(event);
  const { response } = await readJsonBody(event, v.object({ response: v.looseObject({}) }));
  const joining = !(await readViewer(event, accountsOf(event)));
  return auth.api.verifyPasskeyRegistration({
    headers: event.req.headers,
    body: { response, createSession: joining },
    asResponse: true,
  });
});
