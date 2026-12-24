import { defineHandler } from 'nitro';

import { revokeKey } from '../../../../accounts/keys';
import { recordActivity } from '../../../../accounts/people';
import { readTurboKey } from '../../../../accounts/turbo-user';

/** Revokes the key it comes with, for `turbo logout --invalidate`. */
export default defineHandler(async (event) => {
  const { db, key } = await readTurboKey(event);
  if (key?.user === null) {
    // Other machines share it. `turbo` only reads the message from a body of this shape.
    const message = 'This key belongs to an organization. An admin can revoke it in the dashboard.';
    return Response.json({ error: { code: 'forbidden', message } }, { status: 403 });
  }
  const revoked = key && (await revokeKey(db, key.id, {}));
  if (key && revoked) {
    await recordActivity(db, {
      organization: key.organization,
      actor: key.user.name,
      change: { kind: 'key-revoked', subject: revoked.name },
    });
  }
  return {};
});
