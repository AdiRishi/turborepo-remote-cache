import { formatAge, formatBytes, formatCount, formatHourCount, relativeChange } from '@/lib/format';

import type { Stats } from '../../contract';

import { Sparkline } from './charts/sparkline';
import { Delta } from './delta';
import { Section } from './section';

export function Storage({ stats }: { stats: Stats }) {
  const { latest, history, expirationHours } = stats.storage;
  const first = history[0];
  const growth =
    first && history.length > 1 && latest ? relativeChange(latest.bytes, first.bytes) : null;
  return (
    <Section title="Storage">
      {latest ? (
        <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-4">
          <div>
            <p className="flex items-baseline gap-2.5">
              <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
                {formatBytes(latest.bytes)}
              </span>
              <Delta change={growth === null ? null : { ratio: growth }} better={null} />
            </p>
            <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
              {formatCount(latest.artifacts)} artifacts, kept {formatHourCount(expirationHours)}.
              Measured {formatAge(latest.takenAt, stats.generatedAt)}.
            </p>
          </div>
          {history.length > 1 ? (
            <Sparkline
              values={history.map(({ bytes }) => bytes)}
              className="h-20 w-full text-muted-foreground lg:col-span-3"
            />
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Measured by the first expiry run, at 03:00 UTC.
        </p>
      )}
    </Section>
  );
}
