import type { ReactNode } from 'react';

import { useState } from 'react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  formatBytes,
  formatCount,
  formatDuration,
  formatDuring,
  formatPercent,
} from '@/lib/format';
import { hitRate, RANGE_LABELS, savedPerRun, tasks, timeSaved } from '@/lib/stats';

import type { Stats, TeamActivity } from '../../contract';
import type { Series } from './charts/time-bars';
import type { Metric } from './metric-label';

import { TimeBars } from './charts/time-bars';
import { Headline } from './hero';
import { MetricLabel } from './metric-label';
import { TaskCascade } from './task-cascade';
import { TeamName } from './team-name';

const HOUR = 3_600_000;

function Figure({
  label,
  children,
  detail,
}: {
  label: Metric;
  children: ReactNode;
  detail?: string;
}) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">
        <MetricLabel label={label} />
      </dt>
      <dd className="mt-1 text-lg font-semibold tracking-[-0.02em]">{children}</dd>
      {detail ? <dd className="text-sm text-muted-foreground">{detail}</dd> : null}
    </div>
  );
}

interface SavedPoint {
  start: number;
  saved: number;
}

// The server reports each team's time saved per bucket as one number, without the split between caches.
const SAVED: readonly Series<SavedPoint>[] = [
  {
    label: 'Time saved',
    color: 'color-mix(in oklab, var(--foreground) 62%, var(--background))',
    value: (point) => point.saved,
  },
];

function TeamDetails({ team, stats }: { team: TeamActivity; stats: Stats }) {
  const [active, setActive] = useState<number | null>(null);
  const { bucketMs } = stats.range;
  const rate = hitRate(team);
  const perRun = savedPerRun(team);
  const points = stats.series.map((point, index) => ({
    start: point.start,
    saved: team.timeSavedSeries[index] ?? 0,
  }));
  const bucket = active === null ? undefined : points[active];
  return (
    <div className="flex flex-col gap-10 overflow-y-auto px-6 pt-4 pb-10 tabular-nums">
      <section aria-label="Time saved">
        <Headline ms={bucket?.saved ?? timeSaved(team)} className="text-6xl" />
        <p className="mt-3 text-muted-foreground">
          of task time saved{bucket ? ` ${formatDuring(bucket.start, bucketMs)}` : null}
        </p>
        <div className="mt-4">
          <TimeBars
            points={points}
            bucketMs={bucketMs}
            above={SAVED}
            active={active}
            onActiveChange={setActive}
            label={`Time saved by ${team.team} per ${bucketMs === HOUR ? 'hour' : 'day'}`}
            describe={(point) => `${formatDuration(point.saved)} saved`}
            className="h-28"
          />
        </div>
      </section>

      <section aria-label="Tasks">
        <h3 className="mb-4 text-sm text-muted-foreground">{formatCount(tasks(team))} tasks</h3>
        <TaskCascade current={team} previous={null} />
      </section>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-6">
        <Figure label="Cache hit rate">{rate === null ? '–' : formatPercent(rate)}</Figure>
        <Figure label="Saved per run">{perRun === null ? '–' : formatDuration(perRun)}</Figure>
        <Figure
          label="Turborepo runs"
          detail={`${formatCount(team.ciRuns)} in CI, ${formatCount(team.agentRuns)} by agents`}
        >
          {formatCount(team.runs)}
        </Figure>
        <Figure label="Stored" detail={`${formatCount(team.storedArtifacts)} artifacts`}>
          {formatBytes(team.storedBytes)}
        </Figure>
      </dl>
    </div>
  );
}

/** One team's activity in the range, in a sheet over the dashboard. */
export function TeamSheet({
  stats,
  team,
  onTeamChange,
}: {
  stats: Stats;
  team: string | null;
  onTeamChange: (team: string | null) => void;
}) {
  const activity = stats.teams.find((candidate) => candidate.team === team);
  // The sheet keeps showing the last team while it slides out.
  const [shown, setShown] = useState(activity);
  if (activity && activity !== shown) {
    setShown(activity);
  }
  return (
    <Sheet
      open={activity !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          onTeamChange(null);
        }
      }}
    >
      <SheetContent
        initialFocus="content"
        className="gap-0 outline-none data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        {shown ? (
          <>
            <SheetHeader className="p-6 pr-14">
              <SheetTitle className="flex text-lg">
                <TeamName team={shown.team} />
              </SheetTitle>
              <SheetDescription>{RANGE_LABELS[stats.range.name]}</SheetDescription>
            </SheetHeader>
            <TeamDetails team={shown} stats={stats} />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
