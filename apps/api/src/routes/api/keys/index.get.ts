import type { Key } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { listKeys } from '../../../accounts/keys';
import { accountsOf, membershipIn, viewerOf } from '../../../accounts/request';
import { parseInput } from '../../../utils/http';

const Query = v.object({ organization: v.string() });

/** The viewer's own keys in one organization. */
export default defineHandler((event): Promise<Key[]> => {
  const { organization } = parseInput(Query, Object.fromEntries(event.url.searchParams));
  const { id } = membershipIn(event, organization);
  return listKeys(accountsOf(event).db, id, viewerOf(event).id);
});
