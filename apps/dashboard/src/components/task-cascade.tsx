import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';

import { formatBytes, formatCount, formatPercent } from '@/lib/format';
import { RANGE_LABELS, serverHitRate, tasks } from '@/lib/stats';

import type { Activity, Stats } from '../../contract';

import { Delta, rateChange } from './delta';
import { MetricLabel } from './metric-label';
import { Section } from './section';

const ratio = (count: number, total: number) => (total === 0 ? null : count / total);

const lookups = (activity: Activity) => activity.remoteHits + activity.remoteMisses;

/** The stops a task makes, in order. Each one receives what the stop before it didn't answer. */
const STOPS = [
  {
    name: 'Local cache hits',
    color: 'var(--local)',
    arrived: tasks,
    count: (activity: Activity) => activity.localHits,
    rate: (activity: Activity) => ratio(activity.localHits, tasks(activity)),
    share: (rate: string) => `${rate} of all tasks`,
    better: 'up',
  },
  {
    name: 'Remote cache hits',
    color: 'var(--remote)',
    arrived: lookups,
    count: (activity: Activity) => activity.remoteHits,
    rate: serverHitRate,
    share: (rate: string, activity: Activity) =>
      `${rate} of ${formatCount(lookups(activity))} lookups`,
    better: 'up',
  },
  {
    name: 'Tasks that ran',
    color: 'var(--miss)',
    arrived: (activity: Activity) => activity.remoteMisses,
    count: (activity: Activity) => activity.remoteMisses,
    rate: (activity: Activity) => ratio(activity.remoteMisses, tasks(activity)),
    share: (rate: string) => `${rate} of all tasks`,
    better: 'down',
  },
] as const;

/**
 * Where tasks found their result. Each bar starts where the previous one stopped. Its track shows
 * how many tasks still needed a result.
 */
export function TaskCascade({
  current,
  previous,
}: {
  current: Activity;
  previous: Activity | null;
}) {
  const total = tasks(current);
  const width = (count: number) => `${(ratio(count, total) ?? 0) * 100}%`;
  return (
    <div className="@container">
      <ol className="space-y-6 tabular-nums @2xl:space-y-0">
        {STOPS.map(({ name, color, arrived, count, rate, share, better }) => {
          const answered = count(current);
          const currentRate = rate(current);
          return (
            <li
              key={name}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 @2xl:grid-cols-4 @2xl:gap-x-12 @2xl:py-2"
            >
              <div className="font-medium">
                <MetricLabel label={name} />
              </div>
              <div className="order-last col-span-2 @2xl:order-none" aria-hidden>
                <div
                  className="ml-auto h-3 overflow-hidden rounded-[3px] bg-grid transition-[width] duration-500 ease-out motion-reduce:transition-none @2xl:h-6"
                  style={{ width: width(arrived(current)) }}
                >
                  <div
                    className="h-full rounded-[3px] transition-[width] duration-500 ease-out motion-reduce:transition-none"
                    style={{
                      width: `${(ratio(answered, arrived(current)) ?? 0) * 100}%`,
                      background: color,
                    }}
                  />
                </div>
              </div>
              <div className="text-right @2xl:text-left">
                <p className="flex items-baseline justify-end gap-2.5 @2xl:justify-start">
                  <span className="font-medium">{formatCount(answered)}</span>
                  <Delta
                    change={rateChange(currentRate, previous && rate(previous))}
                    better={better}
                  />
                </p>
                <p className="text-sm text-muted-foreground">
                  {currentRate === null ? '–' : share(formatPercent(currentRate), current)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-5 flex flex-col items-start gap-x-6 gap-y-2 text-sm text-muted-foreground tabular-nums @xl:flex-row @xl:items-center">
        <MetricLabel label="Remote cache transfers" />
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li className="flex items-center gap-1.5">
            <ArrowDownToLine className="size-4" aria-hidden />
            <span className="font-medium text-foreground">
              {formatBytes(current.downloadedBytes)}
            </span>{' '}
            downloaded
          </li>
          <li className="flex items-center gap-1.5">
            <ArrowUpFromLine className="size-4" aria-hidden />
            <span className="font-medium text-foreground">
              {formatBytes(current.uploadedBytes)}
            </span>{' '}
            uploaded
          </li>
        </ul>
      </div>
    </div>
  );
}

/** The range's tasks, or those of one `bucket` in it. */
export function Tasks({ stats, bucket }: { stats: Stats; bucket: Activity | undefined }) {
  const { current, previous } = stats.totals;
  const shown = bucket ?? current;
  return (
    <Section
      title="Tasks"
      aside={
        <p className="text-sm text-muted-foreground tabular-nums">
          {formatCount(tasks(shown))} tasks
        </p>
      }
    >
      {tasks(current) === 0 ? (
        <p className="text-muted-foreground">
          No tasks used the cache in the {RANGE_LABELS[stats.range.name].toLowerCase()}.
        </p>
      ) : (
        <TaskCascade current={shown} previous={bucket ? null : previous} />
      )}
    </Section>
  );
}
