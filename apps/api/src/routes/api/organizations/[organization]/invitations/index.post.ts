import { ROLES } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { recordActivity } from '../../../../../accounts/people';
import { organizationOf, personalOf, viewerOf } from '../../../../../accounts/request';
import { createInvitation, PersonName } from '../../../../../accounts/tickets';
import { readJsonBody } from '../../../../../utils/http';

const NewInvitation = v.object({ name: PersonName, role: v.picklist(ROLES) });

/** Answers with the link, which nothing can show again. */
export default defineHandler(async (event) => {
  const { config, db } = personalOf(event);
  const organization = organizationOf(event).id;
  const { name, role } = await readJsonBody(event, NewInvitation);
  const actor = viewerOf(event).name;
  const ticket = await createInvitation(db, { organization, role, name, invitedBy: actor });
  await recordActivity(db, {
    organization,
    actor,
    change: { kind: 'person-invited', subject: name, role },
  });
  // Browsers never send the part after `#`, so the ticket stays out of logs and referrers.
  return Response.json({ link: `${config.origin}/join#${ticket}` }, { status: 201 });
});
