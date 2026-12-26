import { createDatabase } from 'db0';
import sqlite from 'db0/connectors/node-sqlite';
import { expect, test } from 'vitest';

import { STATS_SCHEMA } from '../src/migrations';
import { migrate } from '../src/utils/migrate';
import { buildStats } from '../src/utils/stats-report';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const statsDatabase = async () => {
  const db = createDatabase(sqlite({ name: ':memory:' }));
  await migrate(db, STATS_SCHEMA);
  return db;
};

type StatsDatabase = Awaited<ReturnType<typeof statsDatabase>>;

const addUploads = async (
  db: StatsDatabase,
  upload: { hour: number; team: string; requests: number; bytes: number },
) => {
  await db.sql`INSERT INTO transfers
      (hour, team, direction, turbo_version, platform, requests, bytes, task_duration_ms)
    VALUES (${upload.hour}, ${upload.team}, 'upload', '', '', ${upload.requests}, ${upload.bytes}, 0)`;
};

const addSnapshot = async (db: StatsDatabase, takenAt: number) => {
  await db.sql`INSERT INTO storage_teams (taken_at, team, artifacts, bytes)
    VALUES (${takenAt}, 'team_a', 100, 5000)`;
  await db.sql`INSERT INTO storage_snapshots (taken_at, artifacts, bytes)
    VALUES (${takenAt}, 100, 5000)`;
};

test('shows no change from the previous period when traffic is steady', async () => {
  const db = await statsDatabase();
  const currentHour = Date.UTC(2026, 9, 20, 0);
  const now = currentHour + 30 * MINUTE;
  for (let hour = currentHour - 20 * 24 * HOUR; hour <= currentHour; hour += HOUR) {
    await db.sql`INSERT INTO cache_events (hour, team, source, outcome, lookups, time_saved_ms)
      VALUES (${hour}, 'team_a', 'LOCAL', 'HIT', 2, 1000)`;
    for (const startedAt of [hour + 10 * MINUTE, hour + 45 * MINUTE].filter((at) => at <= now)) {
      await db.sql`INSERT INTO runs (session_id, team, started_at, ci, agent)
        VALUES (${`run_${startedAt}`}, 'team_a', ${startedAt}, '', '')`;
    }
  }

  const { totals } = await buildStats(db, { range: '7d', expirationHours: 720, now });

  // Each side holds six full days and the first hour of the seventh, which is 145 hourly rows. Runs
  // start at :10 and :45 past each hour, and only the :10 run of the last hour has started by :30.
  expect(totals.current).toMatchObject({ localHits: 290, localTimeSavedMs: 145_000, runs: 289 });
  expect(totals.previous).toMatchObject({ localHits: 290, localTimeSavedMs: 145_000, runs: 289 });
});

test('estimates what is stored now from the latest snapshot and the uploads since', async () => {
  const db = await statsDatabase();
  const takenAt = Date.UTC(2026, 9, 20, 3);
  const now = takenAt + 15 * HOUR;
  await addSnapshot(db, takenAt);
  await addUploads(db, { hour: takenAt - HOUR, team: 'team_a', requests: 7, bytes: 700 });
  await addUploads(db, { hour: takenAt, team: 'team_a', requests: 10, bytes: 1000 });
  await addUploads(db, { hour: takenAt + 9 * HOUR, team: 'team_b', requests: 2, bytes: 300 });

  const { storage, teams } = await buildStats(db, { range: '30d', expirationHours: 720, now });

  expect(storage.latest).toEqual({ takenAt, artifacts: 100, bytes: 5000 });
  expect(storage.estimate).toEqual({ takenAt: now, artifacts: 112, bytes: 6300 });
  expect(teams).toMatchObject([
    { team: 'team_a', storedArtifacts: 110, storedBytes: 6000 },
    { team: 'team_b', storedArtifacts: 2, storedBytes: 300 },
  ]);
});

test('counts only the later part of an hour that a snapshot splits', async () => {
  const db = await statsDatabase();
  const hour = Date.UTC(2026, 9, 20, 14);
  const takenAt = hour + 45 * MINUTE;
  await addSnapshot(db, takenAt);
  await addUploads(db, { hour, team: 'team_a', requests: 40, bytes: 4000 });
  const storageAt = async (now: number) =>
    (await buildStats(db, { range: '30d', expirationHours: 720, now })).storage;

  // The snapshot already counts everything uploaded before it.
  expect((await storageAt(takenAt)).estimate).toBeNull();
  // A quarter of the hour came after the snapshot.
  expect((await storageAt(hour + 2 * HOUR)).estimate).toMatchObject({
    artifacts: 110,
    bytes: 6000,
  });
});
