import type { StatsResponse } from '@turborepo-remote-cache/dashboard/contract';

import { STATS_RANGES } from '@turborepo-remote-cache/dashboard/contract';
import { defineHandler } from 'nitro';
import * as v from 'valibot';

import { requireStatsAccess } from '../accounts/stats-access';
import { readExpirationHours } from '../utils/config';
import { eventEnv } from '../utils/env';
import { parseInput } from '../utils/http';
import { useStatsDatabase } from '../utils/stats';
import { buildStats } from '../utils/stats-report';

const StatsQuery = v.object({
  range: v.optional(v.picklist(STATS_RANGES), '30d'),
  org: v.optional(v.string()),
});

export default defineHandler(async (event): Promise<StatsResponse> => {
  const { range, org } = parseInput(StatsQuery, Object.fromEntries(event.url.searchParams));
  const organization = await requireStatsAccess(event, org);
  const db = await useStatsDatabase();
  if (!db) {
    return { enabled: false };
  }
  return buildStats(db, {
    range,
    organization,
    expirationHours: readExpirationHours(eventEnv(event)),
  });
});
