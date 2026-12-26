import type { Activity, Stats, TeamActivity } from '../contract';

const DAY = 86_400_000;
const TO = Date.UTC(2026, 10, 4);

// How busy each day is, against the rest. The days differ, so a test can tell which one it is looking at.
const DAYS = [1, 0, 2, 3, 4, 8, 2];
const WEEK = 20;

const activity = (scale: number): Activity => ({
  localHits: 40 * scale,
  localMisses: 60 * scale,
  remoteHits: 35 * scale,
  remoteMisses: 25 * scale,
  localTimeSavedMs: 600_000 * scale,
  remoteTimeSavedMs: 900_000 * scale,
  runs: 10 * scale,
  ciRuns: 6 * scale,
  agentRuns: 2 * scale,
  uploads: 25 * scale,
  uploadedBytes: 50_000_000 * scale,
  runTimeMs: 400_000 * scale,
  downloads: 35 * scale,
  downloadedBytes: 70_000_000 * scale,
});

export const team = (name: string, scale: number): TeamActivity => ({
  ...activity(scale),
  team: name,
  storedArtifacts: 100 * scale,
  storedBytes: 200_000_000 * scale,
  timeSavedSeries: DAYS.map((busyness) => (1_500_000 * scale * busyness) / WEEK),
});

/** The week before had half the runs, and the server answered fewer of its lookups. */
const previousWeek: Activity = {
  ...activity(10),
  localHits: 400,
  localMisses: 600,
  remoteHits: 200,
  remoteMisses: 400,
  localTimeSavedMs: 4_000_000,
  remoteTimeSavedMs: 6_000_000,
};

/** A week of stats on a server that the given teams share. */
export const weekOfStats = (teams: TeamActivity[]): Stats => ({
  enabled: true,
  generatedAt: TO,
  range: { name: '7d', from: TO - 7 * DAY, to: TO, bucketMs: DAY },
  totals: { current: activity(WEEK), previous: previousWeek },
  series: DAYS.map((busyness, day) =>
    Object.assign(activity(busyness), { start: TO - (7 - day) * DAY }),
  ),
  allTime: { timeSavedMs: 90 * DAY, since: TO - 60 * DAY },
  storage: {
    expirationHours: 720,
    latest: { takenAt: TO - 3_600_000, artifacts: 900, bytes: 4_200_000_000 },
    estimate: null,
    history: [
      { takenAt: TO - 3 * DAY - 3_600_000, artifacts: 700, bytes: 2_100_000_000 },
      { takenAt: TO - DAY - 3_600_000, artifacts: 1200, bytes: 5_300_000_000 },
      { takenAt: TO - 3_600_000, artifacts: 900, bytes: 4_200_000_000 },
    ],
  },
  teams,
  clients: {
    ci: [
      { name: 'GITHUB_ACTIONS', count: 120 },
      { name: 'local', count: 80 },
    ],
    agents: [{ name: 'claude-code', count: 40 }],
    versions: [{ name: '2.9.0', count: 1200 }],
    platforms: [{ name: 'linux x86_64', count: 1200 }],
  },
});
