import { defineHandler, HTTPError } from 'nitro';

import { removePasskey } from '../../../accounts/passkeys';
import { personalOf, viewerOf } from '../../../accounts/request';

export default defineHandler(async (event) => {
  const removed = await removePasskey(
    personalOf(event),
    viewerOf(event).id,
    event.context.params?.passkey ?? '',
  );
  if (!removed) {
    throw new HTTPError({ status: 409, message: 'You need another way to sign in first' });
  }
  return new Response(null, { status: 204 });
});
