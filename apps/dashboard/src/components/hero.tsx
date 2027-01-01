import type { ReactNode } from 'react';

import { cn } from 'cn';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  durationParts,
  formatCount,
  formatDuration,
  formatDuring,
  formatPercent,
  relativeChange,
} from '@/lib/format';
import { useTweened } from '@/lib/motion';
import { cachedShare, hitRate, RANGE_LABELS, savedPerRun, timeSaved } from '@/lib/stats';

import type { Activity, Stats } from '../../contract';
import type { Series } from './charts/time-bars';
import type { Metric } from './metric-label';

import { TimeBars } from './charts/time-bars';
import { countChange, Delta, rateChange } from './delta';
import { MetricLabel } from './metric-label';

const HOUR = 3_600_000;

/** Where task time went. Blue marks time saved by the remote cache. */
const TIME = {
  remote: {
    label: 'Remote cache saved',
    color: 'var(--remote)',
    value: (activity) => activity.remoteTimeSavedMs,
  },
  local: {
    label: 'Local cache saved',
    color: 'var(--local)',
    value: (activity) => activity.localTimeSavedMs,
  },
  ran: { label: 'Tasks ran for', color: 'var(--miss)', value: (activity) => activity.runTimeMs },
} as const satisfies Record<string, Series<Activity>>;

const SAVED = [TIME.remote, TIME.local];
const SPENT = [TIME.ran];

const sinceDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** A duration set large, with its units light beside it. */
export function Headline({
  ms,
  shown = ms,
  className,
}: {
  ms: number;
  /** The value to draw while `ms` is tweened. Assistive technology always reads `ms`. */
  shown?: number;
  className?: string;
}) {
  return (
    <p
      className={cn('-ml-[0.03em] font-semibold tracking-[-0.055em]', className, 'leading-[0.85]')}
    >
      <span className="sr-only">{formatDuration(ms)}</span>
      {durationParts(shown).map(({ value, unit }) => (
        <span key={unit} className="mr-[0.16em] inline-block last:mr-0" aria-hidden>
          {value}
          <span className="ml-[0.12em] text-[0.42em] font-light tracking-normal text-muted-foreground">
            {unit}
          </span>
        </span>
      ))}
    </p>
  );
}

function Figure({ label, value, change }: { label: Metric; value: string; change: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">
        <MetricLabel label={label} />
      </dt>
      <dd className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
        <span className="text-3xl font-semibold tracking-[-0.03em]">{value}</span>
        {change}
      </dd>
    </div>
  );
}

/** Without a `previous` period to compare with, the figures stand alone. */
export function KeyFigures({
  current,
  previous,
}: {
  current: Activity;
  previous: Activity | null;
}) {
  const share = cachedShare(current);
  const rate = hitRate(current);
  const perRun = savedPerRun(current);
  const previousPerRun = previous && savedPerRun(previous);
  return (
    <div className="@container">
      <dl className="grid grid-cols-2 gap-x-12 gap-y-7 tabular-nums @xl:grid-cols-4">
        <Figure
          label="Task time saved"
          value={share === null ? '–' : formatPercent(share)}
          change={
            <Delta change={rateChange(share, previous && cachedShare(previous))} better="up" />
          }
        />
        <Figure
          label="Cache hit rate"
          value={rate === null ? '–' : formatPercent(rate)}
          change={<Delta change={rateChange(rate, previous && hitRate(previous))} better="up" />}
        />
        <Figure
          label="Saved per run"
          value={perRun === null ? '–' : formatDuration(perRun)}
          change={
            <Delta
              change={
                perRun === null || previousPerRun === null
                  ? null
                  : countChange(perRun, previousPerRun)
              }
              better="up"
            />
          }
        />
        <Figure
          label="Turborepo runs"
          value={formatCount(current.runs)}
          change={
            <Delta change={previous && countChange(current.runs, previous.runs)} better={null} />
          }
        />
      </dl>
    </div>
  );
}

/** Names the timeline's colours and totals each one for the same activity as the headline. */
export function TimeLegend({ activity }: { activity: Activity }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
      {Object.values(TIME).map(({ label, color, value }) => (
        <li key={label} className="flex items-center gap-2">
          <span className="size-2.5 rounded-[3px]" style={{ background: color }} aria-hidden />
          <span className="text-muted-foreground">{label}</span>
          <span className="font-medium">{formatDuration(value(activity))}</span>
        </li>
      ))}
    </ul>
  );
}

/** Time saved rises from the centre line, and time spent running tasks hangs below it. */
export function Timeline({
  stats,
  active,
  onActiveChange,
  className,
}: {
  stats: Pick<Stats, 'series' | 'range'>;
  active: number | null;
  onActiveChange: (index: number | null) => void;
  className?: string;
}) {
  return (
    <TimeBars
      // A new range replays its bars from the start.
      key={stats.range.name}
      points={stats.series}
      bucketMs={stats.range.bucketMs}
      above={SAVED}
      below={SPENT}
      active={active}
      onActiveChange={onActiveChange}
      label={`Time saved and spent per ${stats.range.bucketMs === HOUR ? 'hour' : 'day'}`}
      describe={(point) =>
        `${formatDuration(timeSaved(point))} saved, ${formatDuration(point.runTimeMs)} spent running tasks`
      }
      className={className}
    />
  );
}

export function Hero({
  stats,
  control,
  active,
  onActiveChange,
}: {
  stats: Stats;
  control: ReactNode;
  active: number | null;
  onActiveChange: (index: number | null) => void;
}) {
  const { allTime, range, series, totals } = stats;
  const bucket = active === null ? undefined : series[active];
  const activity = bucket ?? totals.current;
  const saved = timeSaved(activity);
  const totalSaved = timeSaved(totals.current);
  const shownTotal = useTweened(totalSaved);
  const change = relativeChange(totalSaved, timeSaved(totals.previous));
  const period = RANGE_LABELS[range.name].toLowerCase();
  return (
    <section aria-label="Time saved">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-sm text-muted-foreground tabular-nums">
          <span className="text-foreground">{formatDuration(allTime.timeSavedMs)}</span> saved
          {allTime.since === null ? null : ` since ${sinceDate.format(allTime.since)}`}
        </p>
        {control}
      </div>

      <Headline
        ms={saved}
        shown={bucket ? saved : shownTotal}
        className="mt-10 text-[clamp(4.5rem,12vw,8.5rem)]"
      />
      <div className="mt-7 flex flex-wrap items-baseline justify-between gap-x-10 gap-y-3">
        <div className="flex items-baseline gap-3 text-muted-foreground">
          {bucket ? (
            `of task time saved ${formatDuring(bucket.start, range.bucketMs)}`
          ) : (
            <>
              of task time saved in the {period}
              {change === null ? null : (
                <Tooltip toggleable>
                  <TooltipTrigger className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
                    <Delta change={{ ratio: change }} better="up" />
                  </TooltipTrigger>
                  <TooltipContent>
                    Compared with the {period.replace('last', 'previous')}
                  </TooltipContent>
                </Tooltip>
              )}
            </>
          )}
        </div>
        <TimeLegend activity={activity} />
      </div>

      <div className="mt-6">
        <Timeline
          stats={stats}
          active={active}
          onActiveChange={onActiveChange}
          className="h-52 sm:h-64"
        />
      </div>

      <div className="mt-10">
        <KeyFigures current={activity} previous={bucket ? null : totals.previous} />
      </div>
    </section>
  );
}
