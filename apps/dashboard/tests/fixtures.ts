import type { Activity, Stats, TeamActivity } from '../contract';

const DAY = 86_400_000;
const TO = Date.UTC(2026, 10, 4);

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
  timeSavedSeries: Array.from({ length: 7 }, (_, day) => 200_000 * scale * (day + 1)),
});

/** A week of stats on a server that the given teams share. */
export const weekOfStats = (teams: TeamActivity[]): Stats => ({
  enabled: true,
  generatedAt: TO,
  range: { name: '7d', from: TO - 7 * DAY, to: TO, bucketMs: DAY },
  totals: { current: activity(7), previous: activity(5) },
  series: Array.from({ length: 7 }, (_, day) => ({ ...activity(1), start: TO - (7 - day) * DAY })),
  allTime: { timeSavedMs: 90 * DAY, since: TO - 60 * DAY },
  storage: {
    expirationHours: 720,
    latest: { takenAt: TO - 3_600_000, artifacts: 900, bytes: 4_000_000_000 },
    history: [{ takenAt: TO - 3_600_000, artifacts: 900, bytes: 4_000_000_000 }],
  },
  teams,
  clients: {
    ci: [
      { name: 'GitHub Actions', count: 40 },
      { name: 'local', count: 30 },
    ],
    agents: [{ name: 'Claude Code', count: 14 }],
    versions: [{ name: '2.9.0', count: 120 }],
    platforms: [{ name: 'linux x64', count: 120 }],
  },
});
