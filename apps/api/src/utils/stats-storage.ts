import type { Tally } from './inventory';
import type { TeamScope } from './organization-teams';
import type { Database } from './stats';
import type { Int } from './stats-activity';

const HOUR = 3_600_000;

interface Row {
  artifacts: Int;
  bytes: Int;
}

interface TeamTally extends Tally {
  team: string;
}

const toTally = ({ artifacts, bytes }: Row): Tally => ({
  artifacts: Number(artifacts),
  bytes: Number(bytes),
});

/** The snapshot taken at `latest`, and every snapshot in `[from, to)`, oldest first. */
const readSnapshots = async (
  db: Database,
  { like, notLike }: TeamScope,
  { latest, from, to }: { latest: number; from: number; to: number },
) => {
  // A snapshot counts the whole server, so one organization's totals come from its teams.
  const { rows } = await db.sql<{ rows: (Row & { taken_at: Int })[] }>`
    SELECT storage_snapshots.taken_at,
      COALESCE(SUM(storage_teams.artifacts), 0) AS artifacts,
      COALESCE(SUM(storage_teams.bytes), 0) AS bytes
    FROM storage_snapshots LEFT JOIN storage_teams
      ON storage_teams.taken_at = storage_snapshots.taken_at
      AND storage_teams.team LIKE ${like} AND storage_teams.team NOT LIKE ${notLike}
    WHERE storage_snapshots.taken_at = ${latest}
      OR (storage_snapshots.taken_at >= ${from} AND storage_snapshots.taken_at < ${to})
    GROUP BY storage_snapshots.taken_at ORDER BY storage_snapshots.taken_at`;
  return rows.map((row) => Object.assign({ takenAt: Number(row.taken_at) }, toTally(row)));
};

const readTeams = async (db: Database, { like, notLike }: TeamScope, takenAt: number) => {
  const { rows } = await db.sql<{ rows: (Row & { team: string })[] }>`
    SELECT team, artifacts, bytes FROM storage_teams
    WHERE taken_at = ${takenAt} AND team LIKE ${like} AND team NOT LIKE ${notLike}`;
  return rows.map((row): TeamTally => Object.assign({ team: row.team }, toTally(row)));
};

/**
 * What each team uploaded after `since`. Uploads are totalled by the hour, so the hour that contains
 * `since` counts in proportion to how much of it came after.
 */
const readUploads = async (
  db: Database,
  { like, notLike }: TeamScope,
  { since, now }: { since: number; now: number },
) => {
  const splitHour = since - (since % HOUR);
  const elapsed = Math.min(now - splitHour, HOUR);
  const before = elapsed > 0 ? (since - splitHour) / elapsed : 0;
  const { rows } = await db.sql<{
    rows: (Row & { team: string; split_artifacts: Int; split_bytes: Int })[];
  }>`SELECT team, SUM(requests) AS artifacts, SUM(bytes) AS bytes,
      SUM(CASE WHEN hour = ${splitHour} THEN requests ELSE 0 END) AS split_artifacts,
      SUM(CASE WHEN hour = ${splitHour} THEN bytes ELSE 0 END) AS split_bytes
    FROM transfers WHERE direction = 'upload' AND hour >= ${splitHour}
      AND team LIKE ${like} AND team NOT LIKE ${notLike}
    GROUP BY team`;
  return rows
    .map((row): TeamTally => ({
      team: row.team,
      artifacts: Math.round(Number(row.artifacts) - Number(row.split_artifacts) * before),
      bytes: Math.round(Number(row.bytes) - Number(row.split_bytes) * before),
    }))
    .filter(({ artifacts }) => artifacts > 0);
};

const sum = (tallies: readonly Tally[]) =>
  tallies.reduce<Tally>(
    (total, { artifacts, bytes }) => ({
      artifacts: total.artifacts + artifacts,
      bytes: total.bytes + bytes,
    }),
    { artifacts: 0, bytes: 0 },
  );

/**
 * The latest storage snapshot, every snapshot in the range, and an estimate of what is stored now, in
 * total and for each team.
 */
export const readStorage = async (
  db: Database,
  scope: TeamScope,
  { from, to, now }: { from: number; to: number; now: number },
) => {
  const { rows } = await db.sql<{ rows: { taken_at: Int | null }[] }>`
    SELECT MAX(taken_at) AS taken_at FROM storage_snapshots`;
  const takenAt = Number(rows[0]?.taken_at ?? 0);
  if (takenAt === 0) {
    return { latest: null, estimate: null, history: [], teams: new Map<string, Tally>() };
  }
  const [snapshots, stored, uploads] = await Promise.all([
    readSnapshots(db, scope, { latest: takenAt, from, to }),
    readTeams(db, scope, takenAt),
    readUploads(db, scope, { since: takenAt, now }),
  ]);
  const latest = snapshots.at(-1) ?? null;
  const byTeam = Map.groupBy([...stored, ...uploads], ({ team }) => team);
  return {
    latest,
    estimate:
      latest && uploads.length > 0
        ? Object.assign({ takenAt: now }, sum([latest, ...uploads]))
        : null,
    history: snapshots.filter((snapshot) => snapshot.takenAt >= from && snapshot.takenAt < to),
    teams: new Map([...byTeam].map(([team, tallies]) => [team, sum(tallies)])),
  };
};
