import { defineHandler, HTTPError } from 'nitro';

import { recordActivity } from '../../../../../accounts/people';
import { organizationOf, personalOf, viewerOf } from '../../../../../accounts/request';
import { cancelInvitation } from '../../../../../accounts/tickets';

export default defineHandler(async (event) => {
  const { db } = personalOf(event);
  const organization = organizationOf(event).id;
  const name = await cancelInvitation(db, organization, event.context.params?.invitation ?? '');
  if (name === undefined) {
    throw new HTTPError({ status: 404, message: 'This invitation has been used or cancelled' });
  }
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'invitation-cancelled', subject: name },
  });
  return new Response(null, { status: 204 });
});
