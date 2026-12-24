import { KEY_DAYS } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { createKey, daysFromNow, NewKeyFields } from '../../../../../accounts/keys';
import { recordActivity } from '../../../../../accounts/people';
import { accountsOf, organizationOf, viewerOf } from '../../../../../accounts/request';
import { readJsonBody } from '../../../../../utils/http';

const NewKey = v.object({
  ...NewKeyFields.entries,
  /** `null` for a key that lasts until someone revokes it. */
  days: v.nullable(v.picklist(KEY_DAYS)),
});

/** Creates a key that belongs to the organization, and so outlives the admin who made it. */
export default defineHandler(async (event) => {
  const { db } = accountsOf(event);
  const organization = organizationOf(event).id;
  const { name, role, days } = await readJsonBody(event, NewKey);
  const key = await createKey(db, {
    organization,
    user: null,
    name,
    role,
    expiresAt: days === null ? null : daysFromNow(days),
  });
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'key-created', subject: name, role },
  });
  return Response.json({ key }, { status: 201 });
});
