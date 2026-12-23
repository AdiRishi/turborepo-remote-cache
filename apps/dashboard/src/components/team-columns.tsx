import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
} from '@tanstack/react-table';

import { Button } from '@/components/ui/button';
import { Meter, MeterTrack, MeterValue } from '@/components/ui/meter';
import { formatBytes, formatCount, formatDuration, formatPercent } from '@/lib/format';
import { hitRate, timeSaved } from '@/lib/stats';

import type { TeamActivity } from '../../contract';

import { ActivityStrip } from './charts/activity-strip';
import { TeamName } from './team-name';

export const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});

const column = createColumnHelper<typeof features, TeamActivity>();

const numeric = { sortFn: 'basic', sortDescFirst: true } as const;

/** `busiest` is the most time any team saved in one bucket, so every team's strip shares one scale. */
export const teamColumns = (onTeamOpen: (team: string) => void, busiest: number) =>
  column.columns([
    column.accessor('team', {
      header: 'Team',
      sortFn: 'alphanumeric',
      cell: (info) => (
        <Button
          variant="link"
          // The button covers its row, so the whole row opens the team.
          className="h-auto max-w-[42vw] sm:max-w-80 justify-start px-0 text-foreground underline-offset-4 group-hover:underline after:absolute after:inset-0"
          onClick={() => {
            onTeamOpen(info.getValue());
          }}
        >
          <TeamName team={info.getValue()} />
        </Button>
      ),
    }),
    column.display({
      id: 'activity',
      header: () => <span className="text-xs font-normal text-muted-foreground">Activity</span>,
      cell: (info) => (
        <ActivityStrip
          values={info.row.original.timeSavedSeries}
          max={busiest}
          className="h-8 w-full min-w-40"
        />
      ),
    }),
    column.accessor((team) => timeSaved(team), {
      id: 'timeSaved',
      header: 'Time saved',
      ...numeric,
      cell: (info) => formatDuration(info.getValue()),
    }),
    column.accessor((team) => hitRate(team) ?? -1, {
      id: 'hitRate',
      header: 'Hit rate',
      ...numeric,
      cell: (info) => {
        const team = info.row.original;
        const rate = hitRate(team);
        return rate === null ? (
          <span className="text-muted-foreground">–</span>
        ) : (
          <Meter
            value={rate}
            min={0}
            max={1}
            format={formatPercent}
            aria-label={`${team.team} hit rate`}
          >
            <MeterTrack className="max-sm:hidden" />
            <MeterValue />
          </Meter>
        );
      },
    }),
    column.accessor('runs', {
      header: 'Runs',
      ...numeric,
      cell: (info) => formatCount(info.getValue()),
    }),
    column.accessor('storedBytes', {
      header: 'Stored',
      ...numeric,
      cell: (info) => formatBytes(info.getValue()),
    }),
  ]);
