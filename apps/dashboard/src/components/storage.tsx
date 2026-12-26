import { useMemo, useState } from 'react';

import {
  formatAge,
  formatBucket,
  formatBytes,
  formatCount,
  formatHourCount,
  relativeChange,
} from '@/lib/format';

import type { Stats, StorageSnapshot } from '../../contract';

import { HistoryChart } from './charts/history-chart';
import { Delta } from './delta';
import { Section } from './section';

const DAY = 86_400_000;

function Figure({ bytes, since }: { bytes: number; since: number | undefined }) {
  const change = since === undefined ? null : relativeChange(bytes, since);
  return (
    <p className="flex items-baseline gap-2.5">
      <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
        {formatBytes(bytes)}
      </span>
      <Delta change={change === null ? null : { ratio: change }} better={null} />
    </p>
  );
}

/** What the day's measurement changed, named against the one before it. */
const changeSince = (snapshot: StorageSnapshot, before: StorageSnapshot) => {
  const bytes = snapshot.bytes - before.bytes;
  const day = formatBucket(before.takenAt, DAY);
  if (bytes === 0) {
    return `The same as ${day}.`;
  }
  return `${formatBytes(Math.abs(bytes))} ${bytes > 0 ? 'more' : 'less'} than ${day}.`;
};

export function Storage({ stats }: { stats: Stats }) {
  const { latest, estimate, history, expirationHours } = stats.storage;
  const [active, setActive] = useState<number | null>(null);
  const snapshots = useMemo(
    () => (estimate ? [...history, estimate] : history),
    [history, estimate],
  );
  const picked = active === null ? undefined : snapshots[active];
  const before = active === null ? undefined : snapshots[active - 1];
  const points = useMemo(
    () => snapshots.map(({ takenAt, bytes }) => ({ at: takenAt, value: bytes })),
    [snapshots],
  );
  if (!latest) {
    return (
      <Section title="Storage">
        <p className="text-sm text-muted-foreground">
          Measured by the first expiry run, at 03:00 UTC.
        </p>
      </Section>
    );
  }
  const current = estimate ?? latest;
  return (
    <Section title="Storage">
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-4">
        <div>
          {picked ? (
            <Figure bytes={picked.bytes} since={before?.bytes} />
          ) : (
            <Figure
              bytes={current.bytes}
              since={snapshots.length > 1 ? snapshots[0]?.bytes : undefined}
            />
          )}
          {/* Tall enough for either text, so the chart below stays put on narrow screens. */}
          <p className="mt-1.5 min-h-[3lh] text-sm text-pretty text-muted-foreground">
            {picked ? (
              <>
                {picked === estimate
                  ? `About ${formatCount(picked.artifacts)} artifacts now.`
                  : `${formatCount(picked.artifacts)} artifacts on ${formatBucket(picked.takenAt, DAY, { long: true })}.`}{' '}
                {before ? changeSince(picked, before) : null}
              </>
            ) : (
              <>
                {estimate ? 'About ' : null}
                {formatCount(current.artifacts)} artifacts, kept {formatHourCount(expirationHours)}.{' '}
                {estimate ? 'Last measured' : 'Measured'}{' '}
                {formatAge(latest.takenAt, stats.generatedAt)}.
              </>
            )}
          </p>
        </div>
        {snapshots.length > 1 ? (
          <div className="lg:col-span-3">
            <HistoryChart
              points={points}
              estimated={estimate !== null}
              color="var(--remote)"
              active={active}
              onActiveChange={setActive}
              formatValue={formatBytes}
              height={176}
              label="Storage per day"
              valueText={
                picked
                  ? `${picked === estimate ? 'Now, estimated' : formatBucket(picked.takenAt, DAY, { long: true })}: ${formatBytes(picked.bytes)} in ${formatCount(picked.artifacts)} artifacts`
                  : estimate
                    ? 'Every measurement, and an estimate for now'
                    : `All ${history.length} measurements`
              }
            />
          </div>
        ) : null}
      </div>
    </Section>
  );
}
