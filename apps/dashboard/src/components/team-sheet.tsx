import type { ReactNode } from 'react';

import { useState } from 'react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { formatBytes, formatCount, formatDuration, formatPercent } from '@/lib/format';
import { hitRate, RANGE_LABELS, savedPerRun, serverHitRate, tasks, timeSaved } from '@/lib/stats';

import type { Stats, TeamActivity } from '../../contract';

import { StackedBars } from './charts/stacked-bars';
import { HitRateMeter } from './hit-rate-meter';
import { OUTCOMES } from './task-breakdown';

const HOUR = 3_600_000;

function Figure({
  label,
  children,
  detail,
}: {
  label: string;
  children: ReactNode;
  detail?: string;
}) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tracking-[-0.02em]">{children}</dd>
      {detail ? <dd className="text-sm text-muted-foreground">{detail}</dd> : null}
    </div>
  );
}

function TeamDetails({ team, stats }: { team: TeamActivity; stats: Stats }) {
  const rate = hitRate(team);
  const serverRate = serverHitRate(team);
  const perRun = savedPerRun(team);
  const total = tasks(team);
  const points = stats.series.map((point, index) => ({
    start: point.start,
    saved: team.timeSavedSeries[index] ?? 0,
  }));
  return (
    <div className="flex flex-col gap-8 overflow-y-auto px-4 pb-8 tabular-nums">
      <section aria-label="Time saved">
        <p className="flex items-baseline gap-2.5">
          <span className="text-4xl font-semibold tracking-[-0.04em]">
            {formatDuration(timeSaved(team))}
          </span>
          <span className="text-muted-foreground">saved</span>
        </p>
        <h3 className="mt-5 mb-2 text-sm text-muted-foreground">
          Time saved per {stats.range.bucketMs === HOUR ? 'hour' : 'day'}
        </h3>
        <StackedBars
          points={points}
          bucketMs={stats.range.bucketMs}
          layers={[{ series: 'saved', value: (point) => point.saved }]}
          height={110}
          formatValue={formatDuration}
          ariaLabel={`Time saved by ${team.team} per period`}
        />
      </section>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-6">
        <Figure label="Cache hit rate">
          {rate === null ? '–' : <HitRateMeter rate={rate} label="Cache hit rate" />}
        </Figure>
        <Figure label="Server hit rate">
          {serverRate === null ? '–' : formatPercent(serverRate)}
        </Figure>
        <Figure
          label="Runs"
          detail={`${formatCount(team.ciRuns)} in CI, ${formatCount(team.agentRuns)} by agents`}
        >
          {formatCount(team.runs)}
        </Figure>
        <Figure label="Saved per run">{perRun === null ? '–' : formatDuration(perRun)}</Figure>
        <Figure label="Stored" detail={`${formatCount(team.storedArtifacts)} artifacts`}>
          {formatBytes(team.storedBytes)}
        </Figure>
        <Figure label="Downloaded" detail={`${formatCount(team.downloads)} downloads`}>
          {formatBytes(team.downloadedBytes)}
        </Figure>
      </dl>

      <section aria-label="Tasks">
        <h3 className="text-sm text-muted-foreground">{formatCount(total)} tasks</h3>
        <ul className="mt-2 divide-y">
          {OUTCOMES.map((outcome) => {
            const count = outcome.count(team);
            return (
              <li key={outcome.name} className="grid grid-cols-[1fr_auto_3.5rem] gap-x-4 py-2.5">
                <span className="flex items-center gap-2.5">
                  <span
                    className="size-2.5 rounded-[3px]"
                    style={{ background: outcome.color }}
                    aria-hidden
                  />
                  {outcome.name}
                </span>
                <span className="text-right font-medium">{formatCount(count)}</span>
                <span className="text-right text-muted-foreground">
                  {formatPercent(total === 0 ? 0 : count / total)}
                </span>
                <span className="col-span-3 pl-5 text-sm text-muted-foreground">
                  {outcome.detail(team)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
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
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {shown ? (
          <>
            <SheetHeader className="pr-12">
              <SheetTitle className="font-mono text-lg">{shown.team}</SheetTitle>
              <SheetDescription>{RANGE_LABELS[stats.range.name]}</SheetDescription>
            </SheetHeader>
            <TeamDetails team={shown} stats={stats} />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
