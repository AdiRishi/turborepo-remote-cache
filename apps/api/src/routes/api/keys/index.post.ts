import { KEY_DAYS } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { createKey, daysFromNow, mayHold, NewKeyFields } from '../../../accounts/keys';
import { recordActivity } from '../../../accounts/people';
import { accountsOf, membershipIn, viewerOf } from '../../../accounts/request';
import { readJsonBody } from '../../../utils/http';

const NewKey = v.object({
  ...NewKeyFields.entries,
  organization: v.string(),
  days: v.picklist(KEY_DAYS),
});

/** Creates a key for the viewer, and answers with it. Nothing can show it again. */
export default defineHandler(async (event) => {
  const { db } = accountsOf(event);
  const viewer = viewerOf(event);
  const { organization: id, name, role, days } = await readJsonBody(event, NewKey);
  const organization = membershipIn(event, id);
  if (!mayHold(organization.role, role)) {
    throw new HTTPError({
      status: 403,
      message: `A ${organization.role} can't have a key that writes`,
    });
  }
  const key = await createKey(db, {
    organization: id,
    user: viewer.id,
    name,
    role,
    expiresAt: daysFromNow(days),
  });
  await recordActivity(db, {
    organization: id,
    actor: viewer.name,
    change: { kind: 'key-created', subject: name, role },
  });
  return Response.json({ key }, { status: 201 });
});
