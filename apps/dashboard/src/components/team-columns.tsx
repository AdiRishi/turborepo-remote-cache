import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
} from '@tanstack/react-table';

import { Button } from '@/components/ui/button';
import { formatBytes, formatCount, formatDuration } from '@/lib/format';
import { hitRate, tasks, timeSaved } from '@/lib/stats';

import type { TeamActivity } from '../../contract';

import { Sparkline } from './charts/sparkline';
import { HitRateMeter } from './hit-rate-meter';

export const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});

const column = createColumnHelper<typeof features, TeamActivity>();

const numeric = { sortFn: 'basic', sortDescFirst: true } as const;

export const teamColumns = (onTeamOpen: (team: string) => void) =>
  column.columns([
    column.accessor('team', {
      header: 'Team',
      sortFn: 'alphanumeric',
      cell: (info) => (
        <Button
          variant="link"
          className="h-auto px-0 font-mono text-foreground"
          onClick={() => {
            onTeamOpen(info.getValue());
          }}
        >
          {info.getValue()}
        </Button>
      ),
    }),
    column.accessor('runs', {
      header: 'Runs',
      ...numeric,
      cell: (info) => formatCount(info.getValue()),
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
          <HitRateMeter
            rate={rate}
            label={`${team.team} hit rate`}
            title={`${formatCount(tasks(team))} tasks`}
          />
        );
      },
    }),
    column.display({
      id: 'trend',
      header: () => <span className="sr-only">Time saved over the range</span>,
      cell: (info) => (
        <Sparkline
          values={info.row.original.timeSavedSeries}
          className="ml-auto h-5 w-24 text-muted-foreground"
        />
      ),
    }),
    column.accessor((team) => timeSaved(team), {
      id: 'timeSaved',
      header: 'Time saved',
      ...numeric,
      cell: (info) => formatDuration(info.getValue()),
    }),
    column.accessor('storedBytes', {
      header: 'Stored',
      ...numeric,
      cell: (info) => formatBytes(info.getValue()),
    }),
    column.accessor('downloadedBytes', {
      header: 'Downloaded',
      ...numeric,
      cell: (info) => formatBytes(info.getValue()),
    }),
  ]);
