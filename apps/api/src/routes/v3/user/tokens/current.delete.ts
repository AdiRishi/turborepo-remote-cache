import { defineHandler } from 'nitro';

import { revokeLogin } from '../../../../accounts/keys';
import { recordActivity } from '../../../../accounts/people';
import { readTurboKey } from '../../../../accounts/turbo-user';

/** Revokes the key it comes with, for `turbo logout --invalidate`. */
export default defineHandler(async (event) => {
  const { db, token, key } = await readTurboKey(event);
  if (key?.user === null) {
    // Other machines share it. `turbo` only reads the message from a body of this shape.
    const message = 'This key belongs to an organization. An admin can revoke it in the dashboard.';
    return Response.json({ error: { code: 'forbidden', message } }, { status: 403 });
  }
  const revoked = await revokeLogin(db, token);
  if (revoked) {
    await recordActivity(db, {
      organization: revoked.organization,
      actor: revoked.person,
      change: { kind: 'key-revoked', subject: revoked.name },
    });
  }
  return {};
});
