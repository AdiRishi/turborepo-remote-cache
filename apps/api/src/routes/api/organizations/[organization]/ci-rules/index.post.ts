import { defineHandler } from 'nitro';

import { createCiRule, NewCiRule } from '../../../../../accounts/ci-rules';
import { recordActivity } from '../../../../../accounts/people';
import { accountsOf, organizationOf, viewerOf } from '../../../../../accounts/request';
import { readJsonBody } from '../../../../../utils/http';

export default defineHandler(async (event) => {
  const { db } = accountsOf(event);
  const organization = organizationOf(event).id;
  const rule = await readJsonBody(event, NewCiRule);
  await createCiRule(db, organization, rule);
  await recordActivity(db, {
    organization,
    actor: viewerOf(event).name,
    change: { kind: 'ci-allowed', subject: rule.repository, role: rule.role },
  });
  return new Response(null, { status: 204 });
});
