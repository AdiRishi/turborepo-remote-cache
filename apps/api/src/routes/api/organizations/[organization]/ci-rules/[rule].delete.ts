import { defineHandler, HTTPError } from 'nitro';

import { deleteCiRule } from '../../../../../accounts/ci-rules';
import { recordActivity } from '../../../../../accounts/people';
import { accountsOf, organizationOf, viewerOf } from '../../../../../accounts/request';

export default defineHandler(async (event) => {
  const { db } = accountsOf(event);
  const organization = organizationOf(event).id;
  const repository = await deleteCiRule(db, organization, event.context.params?.rule ?? '');
  if (repository === undefined) {
    throw new HTTPError({ status: 404, message: 'This rule is not in the organization' });
  }
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'ci-stopped', subject: repository },
  });
  return new Response(null, { status: 204 });
});
