import { queryOptions } from '@tanstack/react-query';
import * as v from 'valibot';

import type { Activity, StatsRange, StatsResponse } from '../../contract';

import { DEFAULT_ORGANIZATION, STATS_RANGES } from '../../contract';
import { StatsResponseSchema } from './stats-schema';

export const RANGE_LABELS = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
} as const satisfies Record<StatsRange, string>;

/** The keys that pick each range in the standalone dashboard. */
export const RANGE_SHORTCUTS = {
  '24h': '1',
  '7d': '2',
  '30d': '3',
  '90d': '4',
} as const satisfies Record<StatsRange, string>;

/** The dashboard's search parameters: the range and organization it shows, and the team whose details are open. */
export const DashboardSearch = v.object({
  range: v.optional(v.fallback(v.picklist(STATS_RANGES), '30d'), '30d'),
  org: v.fallback(v.optional(v.string()), undefined),
  // The router parses `?team=123` as a number, and team names can be numeric.
  team: v.fallback(
    v.optional(v.pipe(v.union([v.string(), v.number()]), v.transform(String))),
    undefined,
  ),
});

/** The server has accounts, and the person looking can't read its stats, or can't any more. */
export class StatsDeniedError extends Error {
  override name = 'StatsDeniedError';
}

/**
 * One organization's stats, or the whole server's when it has no accounts. The first organization's are what the
 * server answers when nobody asks for another, so both share a request.
 */
export const statsQuery = (range: StatsRange, organization = DEFAULT_ORGANIZATION) =>
  queryOptions({
    queryKey: ['stats', range, organization],
    queryFn: async ({ signal }): Promise<StatsResponse> => {
      const org =
        organization === DEFAULT_ORGANIZATION ? '' : `&org=${encodeURIComponent(organization)}`;
      const response = await fetch(`/stats?range=${range}${org}`, { signal });
      if (!response.ok) {
        const message = `The server answered ${response.status} ${response.statusText}`.trim();
        throw response.status === 401 || response.status === 403
          ? new StatsDeniedError(message)
          : new Error(message);
      }
      return v.parse(StatsResponseSchema, await response.json());
    },
    refetchInterval: 60_000,
  });

export const timeSaved = (activity: Activity) =>
  activity.localTimeSavedMs + activity.remoteTimeSavedMs;

export const cacheHits = (activity: Activity) => activity.localHits + activity.remoteHits;

/**
 * Tasks that looked up the cache. Every task checks the local cache and asks the server only after a
 * local miss, so a task is a local hit, a remote hit, or a remote miss.
 */
export const tasks = (activity: Activity) => cacheHits(activity) + activity.remoteMisses;

export const hitRate = (activity: Activity) => {
  const total = tasks(activity);
  return total === 0 ? null : cacheHits(activity) / total;
};

/** The share of lookups that reached this server and found the artifact. */
export const serverHitRate = (activity: Activity) => {
  const lookups = activity.remoteHits + activity.remoteMisses;
  return lookups === 0 ? null : activity.remoteHits / lookups;
};

export const savedPerRun = (activity: Activity) =>
  activity.runs === 0 ? null : timeSaved(activity) / activity.runs;

/**
 * The share of all task time that caches replayed instead of running. Run time arrives with uploads, so
 * a range with misses but no reported run time has no share.
 */
export const cachedShare = (activity: Activity) => {
  const saved = timeSaved(activity);
  if (activity.runTimeMs === 0 && activity.remoteMisses > 0) {
    return null;
  }
  return saved + activity.runTimeMs === 0 ? null : saved / (saved + activity.runTimeMs);
};
