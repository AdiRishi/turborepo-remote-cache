import type { ErrorComponentProps } from '@tanstack/react-router';

import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

import { PendingPage } from '@/components/pending-page';
import { LoadError } from '@/components/states';
import { UsageFrame } from '@/components/usage-frame';
import { UsagePage } from '@/components/usage-page';
import { currentOrganization, loadViewer } from '@/lib/accounts';
import { DashboardSearch, statsQuery } from '@/lib/stats';

import { DEFAULT_ORGANIZATION } from '../../contract';

export const Route = createFileRoute('/')({
  validateSearch: DashboardSearch,
  loaderDeps: ({ search }) => ({ range: search.range, org: search.org }),
  loader: async ({ context, deps }) => {
    const stats = context.queryClient.query({ ...statsQuery(deps.range), staleTime: 'static' });
    // Someone who isn't signed in can't read stats, and loadViewer sends them to sign in.
    stats.catch(() => undefined);
    const viewer = await loadViewer(context.queryClient);
    if (!viewer || currentOrganization(viewer, deps.org)?.id === DEFAULT_ORGANIZATION) {
      await stats;
    }
    return { viewer };
  },
  component: UsagePage,
  // The prerendered shell shows this until the first stats arrive, so it must not depend on them.
  pendingComponent: PendingPage,
  errorComponent: ErrorPage,
});

function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const queryErrorResetBoundary = useQueryErrorResetBoundary();
  // A retry re-runs the loader, whose query must not replay the cached error.
  useEffect(() => {
    queryErrorResetBoundary.reset();
  }, [queryErrorResetBoundary]);
  return (
    <UsageFrame>
      <LoadError
        error={error}
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </UsageFrame>
  );
}
