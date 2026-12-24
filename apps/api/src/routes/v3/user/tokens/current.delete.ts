import { defineHandler } from 'nitro';

import { revokeLogin } from '../../../../accounts/keys';
import { recordActivity } from '../../../../accounts/people';
import { readTurboKey } from '../../../../accounts/turbo-user';

/** Revokes the key it comes with, for `turbo logout`. */
export default defineHandler(async (event) => {
  const { db, token, key } = await readTurboKey(event);
  if (key?.user === null) {
    // Other machines share it. `turbo` needs a body of this shape, although it shows its own message.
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
