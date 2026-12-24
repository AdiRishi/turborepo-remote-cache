import { defineHandler } from 'nitro';

import { OrganizationName, renameOrganization } from '../../../../accounts/organizations';
import { accountsOf, organizationOf, viewerOf } from '../../../../accounts/request';
import { readJsonBody } from '../../../../utils/http';

export default defineHandler(async (event) => {
  const { name } = await readJsonBody(event, OrganizationName);
  await renameOrganization(accountsOf(event).db, viewerOf(event).name, organizationOf(event), name);
  return new Response(null, { status: 204 });
});
