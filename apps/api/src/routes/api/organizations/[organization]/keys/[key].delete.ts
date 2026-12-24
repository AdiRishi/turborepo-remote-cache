import { defineHandler, HTTPError } from 'nitro';

import { revokeKey } from '../../../../../accounts/keys';
import { recordActivity } from '../../../../../accounts/people';
import { accountsOf, organizationOf, viewerOf } from '../../../../../accounts/request';

/** Revokes any key of the organization, whoever it belongs to. */
export default defineHandler(async (event) => {
  const { db } = accountsOf(event);
  const organization = organizationOf(event).id;
  const revoked = await revokeKey(db, event.context.params?.key ?? '', { organization });
  if (!revoked) {
    throw new HTTPError({ status: 404, message: 'This key is not in the organization' });
  }
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'key-revoked', subject: revoked.name },
  });
  return new Response(null, { status: 204 });
});
