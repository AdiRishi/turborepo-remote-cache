import { defineHandler } from 'nitro';

import { createOrganization, OrganizationName } from '../../../accounts/organizations';
import { accountsOf, viewerOf } from '../../../accounts/request';
import { readJsonBody } from '../../../utils/http';

export default defineHandler(async (event) => {
  const { name } = await readJsonBody(event, OrganizationName);
  event.res.status = 201;
  return createOrganization(accountsOf(event).db, viewerOf(event).name, name);
});
