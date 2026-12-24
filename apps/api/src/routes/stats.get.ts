import type { StatsResponse } from '@turborepo-remote-cache/dashboard/contract';
import type { H3Event } from 'nitro';

import { DEFAULT_ORGANIZATION, STATS_RANGES } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { forbidCaching } from '../accounts/request';
import { readViewer, useAccounts } from '../accounts/session';
import { readExpirationHours } from '../utils/config';
import { eventEnv } from '../utils/env';
import { parseInput } from '../utils/http';
import { useStatsDatabase } from '../utils/stats';
import { buildStats } from '../utils/stats-report';

const StatsQuery = v.object({
  range: v.optional(v.picklist(STATS_RANGES), '30d'),
});

/** Stats are public until accounts are on. They belong to the first organization, so they then need a member. */
const requireAccess = async (event: H3Event) => {
  const accounts = await useAccounts(event);
  if (!accounts) {
    return;
  }
  forbidCaching(event);
  const viewer = await readViewer(event, accounts);
  if (!viewer) {
    throw new HTTPError({ status: 401, message: 'Sign in first' });
  }
  if (!viewer.organizations.some(({ id }) => id === DEFAULT_ORGANIZATION)) {
    throw new HTTPError({ status: 403, message: 'These stats belong to another organization' });
  }
};

export default defineHandler(async (event): Promise<StatsResponse> => {
  await requireAccess(event);
  const { range } = parseInput(StatsQuery, Object.fromEntries(event.url.searchParams));
  const db = await useStatsDatabase();
  if (!db) {
    return { enabled: false };
  }
  return buildStats(db, { range, expirationHours: readExpirationHours(eventEnv(event)) });
});
