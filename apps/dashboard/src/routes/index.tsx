import type { ErrorComponentProps } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { useQueryErrorResetBoundary, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useCallback, useEffect } from 'react';

import { CommandPalette, RangeShortcuts } from '@/components/command-palette';
import { Dashboard } from '@/components/dashboard';
import { SiteHeader } from '@/components/site-header';
import { LoadError, Loading, NoActivity, StatsDisabled } from '@/components/states';
import { useRefreshFailureToast } from '@/hooks/use-refresh-failure-toast';
import { DashboardSearch, statsQuery } from '@/lib/stats';

import type { StatsRange } from '../../contract';

export const Route = createFileRoute('/')({
  validateSearch: DashboardSearch,
  loaderDeps: ({ search }) => ({ range: search.range }),
  loader: ({ context, deps }) =>
    context.queryClient.query({ ...statsQuery(deps.range), staleTime: 'static' }),
  component: DashboardPage,
  // The prerendered shell shows this until the first stats arrive, so it must not depend on them.
  pendingComponent: PendingPage,
  errorComponent: ErrorPage,
});

function PageFrame({
  updatedAt,
  actions,
  children,
}: {
  updatedAt?: number;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <SiteHeader updatedAt={updatedAt} actions={actions} />
      <main className="mx-auto max-w-6xl px-5 sm:px-8">{children}</main>
    </div>
  );
}

function DashboardPage() {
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
      <PageFrame>
        <StatsDisabled />
      </PageFrame>
    );
  }
  if (data.allTime.since === null) {
    return (
      <PageFrame updatedAt={data.generatedAt}>
        <NoActivity />
      </PageFrame>
    );
  }
  return (
    <PageFrame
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
    </PageFrame>
  );
}

function PendingPage() {
  return (
    <PageFrame>
      <Loading />
    </PageFrame>
  );
}

function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const queryErrorResetBoundary = useQueryErrorResetBoundary();
  // A retry re-runs the loader, whose query must not replay the cached error.
  useEffect(() => {
    queryErrorResetBoundary.reset();
  }, [queryErrorResetBoundary]);
  return (
    <PageFrame>
      <LoadError
        error={error}
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </PageFrame>
  );
}
