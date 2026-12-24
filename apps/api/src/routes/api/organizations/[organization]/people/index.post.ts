import { ROLES } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { isAllowedEmail } from '../../../../../accounts/address';
import { addPerson, recordActivity } from '../../../../../accounts/people';
import { accountsOf, organizationOf, viewerOf } from '../../../../../accounts/request';
import { readJsonBody } from '../../../../../utils/http';

const NewPerson = v.object({
  email: v.pipe(v.string(), v.trim(), v.toLowerCase(), v.email()),
  role: v.picklist(ROLES),
});

export default defineHandler(async (event) => {
  const { config, db } = accountsOf(event);
  const organization = organizationOf(event).id;
  const { email, role } = await readJsonBody(event, NewPerson);
  if (!isAllowedEmail(config, email)) {
    throw new HTTPError({
      status: 400,
      message: `This server accepts ${config.allowedDomains?.join(', ')} addresses`,
    });
  }
  if (config.adminEmails.includes(email)) {
    throw new HTTPError({
      status: 409,
      message: 'Server admins are already in every organization',
    });
  }
  const name = await addPerson(db, { organization, email, role });
  if (name === undefined) {
    throw new HTTPError({ status: 409, message: `${email} is already in this organization` });
  }
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'person-added', subject: name, role },
  });
  return new Response(null, { status: 204 });
});
