import type { Share, Stats, StatsRange } from '@turborepo-remote-cache/dashboard/contract';

import type { Tally } from './inventory';
import type { TeamScope } from './organization-teams';
import type { Database } from './stats';
import type { Cell, Int } from './stats-activity';

import { teamsOf } from './organization-teams';
import { readActivity, sumCells } from './stats-activity';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const RANGES = {
  '24h': { buckets: 24, bucketMs: HOUR },
  '7d': { buckets: 7, bucketMs: DAY },
  '30d': { buckets: 30, bucketMs: DAY },
  '90d': { buckets: 90, bucketMs: DAY },
} as const satisfies Record<StatsRange, { buckets: number; bucketMs: number }>;

const readAllTime = async (db: Database, { like, notLike }: TeamScope) => {
  const { rows } = await db.sql<{ rows: { saved: Int | null; since: Int | null }[] }>`
    SELECT SUM(time_saved_ms) AS saved, MIN(hour) AS since FROM cache_events
    WHERE team LIKE ${like} AND team NOT LIKE ${notLike}`;
  const since = rows[0]?.since ?? null;
  return { timeSavedMs: Number(rows[0]?.saved ?? 0), since: since === null ? null : Number(since) };
};

interface ShareRows {
  rows: { name: string; count: Int }[];
}

const toShares = ({ rows }: ShareRows, unnamed: string): Share[] =>
  rows.map((row) => ({ name: row.name || unnamed, count: Number(row.count) }));

const readClients = async (
  db: Database,
  { like, notLike }: TeamScope,
  { from, to }: { from: number; to: number },
) => {
  const [ci, agents, versions, platforms] = await Promise.all([
    db.sql<ShareRows>`SELECT ci AS name, COUNT(*) AS count FROM runs
      WHERE started_at >= ${from} AND started_at < ${to}
        AND team LIKE ${like} AND team NOT LIKE ${notLike} GROUP BY ci ORDER BY count DESC`,
    db.sql<ShareRows>`SELECT agent AS name, COUNT(*) AS count FROM runs
      WHERE started_at >= ${from} AND started_at < ${to} AND agent <> ''
        AND team LIKE ${like} AND team NOT LIKE ${notLike}
      GROUP BY agent ORDER BY count DESC`,
    db.sql<ShareRows>`SELECT turbo_version AS name, SUM(requests) AS count FROM transfers
      WHERE hour >= ${from} AND hour < ${to}
        AND team LIKE ${like} AND team NOT LIKE ${notLike} GROUP BY turbo_version ORDER BY count DESC`,
    db.sql<ShareRows>`SELECT platform AS name, SUM(requests) AS count FROM transfers
      WHERE hour >= ${from} AND hour < ${to}
        AND team LIKE ${like} AND team NOT LIKE ${notLike} GROUP BY platform ORDER BY count DESC`,
  ]);
  return {
    ci: toShares(ci, 'local'),
    agents: toShares(agents, 'unknown'),
    versions: toShares(versions, 'unknown'),
    platforms: toShares(platforms, 'unknown'),
  };
};

interface SnapshotRows {
  rows: { taken_at: Int; artifacts: Int; bytes: Int }[];
}

const toSnapshot = (row: SnapshotRows['rows'][number]) => ({
  takenAt: Number(row.taken_at),
  artifacts: Number(row.artifacts),
  bytes: Number(row.bytes),
});

/** The latest storage snapshot, what each team had stored then, and every snapshot in the range. */
const readStorage = async (
  db: Database,
  { like, notLike }: TeamScope,
  { from, to }: { from: number; to: number },
) => {
  const taken = await db.sql<{ rows: { taken_at: Int | null }[] }>`
    SELECT MAX(taken_at) AS taken_at FROM storage_snapshots`;
  const latest = taken.rows[0]?.taken_at ?? null;
  if (latest === null) {
    return { latest: null, teams: new Map<string, Tally>(), history: [] };
  }
  // A snapshot counts the whole server, so one organization's totals come from its teams.
  const [snapshots, teams] = await Promise.all([
    db.sql<SnapshotRows>`SELECT storage_snapshots.taken_at,
        COALESCE(SUM(storage_teams.artifacts), 0) AS artifacts,
        COALESCE(SUM(storage_teams.bytes), 0) AS bytes
      FROM storage_snapshots LEFT JOIN storage_teams
        ON storage_teams.taken_at = storage_snapshots.taken_at
        AND storage_teams.team LIKE ${like} AND storage_teams.team NOT LIKE ${notLike}
      WHERE storage_snapshots.taken_at = ${latest}
        OR (storage_snapshots.taken_at >= ${from} AND storage_snapshots.taken_at < ${to})
      GROUP BY storage_snapshots.taken_at ORDER BY storage_snapshots.taken_at`,
    db.sql<{ rows: { team: string; artifacts: Int; bytes: Int }[] }>`
      SELECT team, artifacts, bytes FROM storage_teams
      WHERE taken_at = ${latest} AND team LIKE ${like} AND team NOT LIKE ${notLike}`,
  ]);
  const history = snapshots.rows.map(toSnapshot);
  return {
    latest: history.at(-1) ?? null,
    teams: new Map(
      teams.rows.map((row): [string, Tally] => [
        row.team,
        { artifacts: Number(row.artifacts), bytes: Number(row.bytes) },
      ]),
    ),
    history: history.filter(({ takenAt }) => takenAt >= from && takenAt < to),
  };
};

const timeline = (from: number, count: number, step: number) =>
  Array.from({ length: count }, (_, index) => from + index * step);

/** Each team's activity in the range, what it had stored, and its time saved per bucket. */
const teamActivity = (
  byTeam: Map<string, Cell[]>,
  stored: Map<string, Tally>,
  starts: readonly number[],
  prefix: string,
) =>
  [...new Set([...byTeam.keys(), ...stored.keys()])].map((team) => {
    const cells = byTeam.get(team) ?? [];
    const saved = new Map(
      cells.map(({ bucket, activity }) => [
        bucket,
        activity.localTimeSavedMs + activity.remoteTimeSavedMs,
      ]),
    );
    return Object.assign({ team: team.slice(prefix.length) }, sumCells(cells), {
      storedArtifacts: stored.get(team)?.artifacts ?? 0,
      storedBytes: stored.get(team)?.bytes ?? 0,
      timeSavedSeries: starts.map((start) => saved.get(start) ?? 0),
    });
  });

export const buildStats = async (
  db: Database,
  {
    range,
    expirationHours,
    organization,
    now = Date.now(),
  }: {
    range: StatsRange;
    expirationHours: number;
    /** Counts only this organization's teams. A server without accounts has none, and counts them all. */
    organization?: string | undefined;
    now?: number;
  },
): Promise<Stats> => {
  const { buckets, bucketMs } = RANGES[range];
  const from = now - (now % bucketMs) - (buckets - 1) * bucketMs;
  const to = from + buckets * bucketMs;
  const period = to - from;
  const scope = teamsOf(organization);

  // The last bucket is still in progress, so the previous range ends one period before now, not at
  // `from`. Hourly totals can't be split, so it includes the whole hour that contains its end.
  const [current, previous, allTime, clients, storage] = await Promise.all([
    readActivity(db, scope, { from, to, bucketMs }),
    readActivity(db, scope, { from: from - period, to: now - period, bucketMs }),
    readAllTime(db, scope),
    readClients(db, scope, { from, to }),
    readStorage(db, scope, { from, to }),
  ]);
  const byBucket = Map.groupBy(current, (cell) => cell.bucket);
  const byTeam = Map.groupBy(current, (cell) => cell.team);
  const starts = timeline(from, buckets, bucketMs);

  return {
    enabled: true,
    generatedAt: now,
    range: { name: range, from, to, bucketMs },
    totals: { current: sumCells(current), previous: sumCells(previous) },
    series: starts.map((start) => Object.assign({ start }, sumCells(byBucket.get(start)))),
    allTime,
    storage: { expirationHours, latest: storage.latest, history: storage.history },
    teams: teamActivity(byTeam, storage.teams, starts, scope.prefix),
    clients,
  };
};
