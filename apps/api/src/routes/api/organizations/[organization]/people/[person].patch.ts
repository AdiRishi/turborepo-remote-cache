import { ROLES } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { recordActivity, setRole } from '../../../../../accounts/people';
import {
  accountsOf,
  organizationOf,
  readOtherPerson,
  viewerOf,
} from '../../../../../accounts/request';
import { readJsonBody } from '../../../../../utils/http';

const NewRole = v.object({ role: v.picklist(ROLES) });

export default defineHandler(async (event) => {
  const { role } = await readJsonBody(event, NewRole);
  const person = await readOtherPerson(event);
  const { db } = accountsOf(event);
  const organization = organizationOf(event).id;
  if (!(await setRole(db, organization, person.id, role))) {
    throw new HTTPError({ status: 404, message: 'This person is not in the organization' });
  }
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'person-role-changed', subject: person.name, role },
  });
  return new Response(null, { status: 204 });
});
