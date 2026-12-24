import { getRouteApi } from '@tanstack/react-router';
import { useCallback } from 'react';

import { CommandPalette, RangeShortcuts } from '@/components/command-palette';
import { Dashboard } from '@/components/dashboard';
import { NoActivity, StatsDisabled } from '@/components/states';
import { useStats } from '@/hooks/use-stats';

import type { StatsRange, Viewer } from '../../contract';

import { UsageFrame } from './usage-frame';

const Route = getRouteApi('/');

/** The stats in the range that the address picks. */
export function UsageDashboard({
  viewer,
  organization,
}: {
  viewer: Viewer | null;
  organization: string | undefined;
}) {
  const { range, team } = Route.useSearch();
  const navigate = Route.useNavigate();
  const data = useStats(range, organization);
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
        <NoActivity accounts={viewer !== null} />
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
