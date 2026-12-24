import { defineHandler, HTTPError } from 'nitro';

import { revokeKey } from '../../../accounts/keys';
import { recordActivity } from '../../../accounts/people';
import { accountsOf, viewerOf } from '../../../accounts/request';

/** Revokes one of the viewer's own keys. */
export default defineHandler(async (event) => {
  const { db } = accountsOf(event);
  const viewer = viewerOf(event);
  const revoked = await revokeKey(db, event.context.params?.key ?? '', { user: viewer.id });
  if (!revoked) {
    throw new HTTPError({ status: 404, message: 'You have no such key' });
  }
  await recordActivity(db, {
    organization: revoked.organization,
    actor: viewer.name,
    change: { kind: 'key-revoked', subject: revoked.name },
  });
  return new Response(null, { status: 204 });
});
