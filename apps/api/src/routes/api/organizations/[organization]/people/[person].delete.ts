import { defineHandler } from 'nitro';

import { recordActivity, removePerson } from '../../../../../accounts/people';
import {
  accountsOf,
  organizationOf,
  readOtherPerson,
  viewerOf,
} from '../../../../../accounts/request';

export default defineHandler(async (event) => {
  const person = await readOtherPerson(event);
  const { db } = accountsOf(event);
  const organization = organizationOf(event).id;
  await removePerson(db, organization, person.id);
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'person-removed', subject: person.name },
  });
  return new Response(null, { status: 204 });
});
