import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useCallback } from 'react';

import { CommandPalette, RangeShortcuts } from '@/components/command-palette';
import { Dashboard } from '@/components/dashboard';
import { NoActivity, StatsDisabled } from '@/components/states';
import { useRefreshFailureToast } from '@/hooks/use-refresh-failure-toast';
import { statsQuery } from '@/lib/stats';

import type { StatsRange, Viewer } from '../../contract';

import { UsageFrame } from './usage-frame';

const Route = getRouteApi('/');

/** The stats in the range that the address picks. */
export function UsageDashboard({ viewer }: { viewer: Viewer | null }) {
  const { range, team } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, isRefetchError, errorUpdatedAt, refetch } = useSuspenseQuery(statsQuery(range));
  useRefreshFailureToast({ failed: isRefetchError, failedAt: errorUpdatedAt, retry: refetch });
  const changeRange = useCallback(
    (next: StatsRange) => {
      void navigate({
        search: (search) => ({ ...search, range: next }),
        resetScroll: false,
        viewTransition: true,
      });
    },
    [navigate],
  );
  const changeTeam = useCallback(
    (next: string | null) => {
      void navigate({
        search: (search) => ({ ...search, team: next ?? undefined }),
        resetScroll: false,
      });
    },
    [navigate],
  );
  if (!data.enabled) {
    return (
      <UsageFrame viewer={viewer}>
        <StatsDisabled />
      </UsageFrame>
    );
  }
  if (data.allTime.since === null) {
    return (
      <UsageFrame viewer={viewer} updatedAt={data.generatedAt}>
        <NoActivity />
      </UsageFrame>
    );
  }
  return (
    <UsageFrame
      viewer={viewer}
      updatedAt={data.generatedAt}
      actions={
        <CommandPalette
          teams={data.teams.map((activity) => activity.team)}
          onRangeChange={changeRange}
          onTeamOpen={changeTeam}
        />
      }
    >
      <RangeShortcuts onPick={changeRange} />
      <Dashboard
        stats={data}
        onRangeChange={changeRange}
        team={team ?? null}
        onTeamChange={changeTeam}
      />
    </UsageFrame>
  );
}
