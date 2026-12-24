import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { useAccounts } from '../../accounts/accounts';
import { createCiKey } from '../../accounts/ci-rules';
import { readWorkflow } from '../../accounts/github-actions';
import { forbidCaching } from '../../accounts/request';
import { bearerToken } from '../../utils/access';
import { parseInput } from '../../utils/http';

const Query = v.object({ organization: v.optional(v.pipe(v.string(), v.nonEmpty())) });

/** Swaps the statement GitHub signed for a running workflow for a key that lasts as long as its job. */
export default defineHandler(async (event) => {
  forbidCaching(event);
  const accounts = await useAccounts(event);
  if (!accounts) {
    throw new HTTPError({ status: 404, message: 'Accounts are not turned on' });
  }
  const { config, db } = accounts;
  const { organization } = parseInput(Query, Object.fromEntries(event.url.searchParams));
  const workflow = await readWorkflow(bearerToken(event) ?? '', config.origin).catch(
    (error: unknown) => {
      console.error('[accounts] A workflow was refused', error);
      throw new HTTPError({
        status: 401,
        message: `This server couldn't confirm that GitHub signed this for ${config.origin}`,
      });
    },
  );
  const result = await createCiKey(db, workflow, organization);
  if (result.kind === 'ambiguous') {
    throw new HTTPError({
      status: 409,
      message: `Several organizations have rules for ${workflow.repository}. Name one with the ID that the dashboard shows in its address`,
    });
  }
  if (result.kind === 'refused') {
    throw new HTTPError({
      status: 403,
      message: `No rule lets ${workflow.repository} in from ${workflow.ref} (${workflow.event_name})`,
    });
  }
  return Response.json(
    { key: result.key, expiresAt: result.expiresAt, organization: result.organization },
    { status: 201, headers: { 'cache-control': 'no-store' } },
  );
});
