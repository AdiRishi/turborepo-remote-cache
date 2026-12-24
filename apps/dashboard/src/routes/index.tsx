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

export const Route = createFileRoute('/')({
  validateSearch: DashboardSearch,
  loaderDeps: ({ search }) => ({ range: search.range, org: search.org }),
  loader: async ({ context: { queryClient }, deps }) => {
    const load = (organization?: string) =>
      queryClient.query({ ...statsQuery(deps.range, organization), staleTime: 'static' });
    // Started early for a server without accounts, which answers it. With accounts, it needs a member.
    const early = load(deps.org);
    early.catch(() => undefined);
    const viewer = await loadViewer(queryClient);
    const organization = viewer ? currentOrganization(viewer, deps.org)?.id : undefined;
    if (!viewer) {
      await early;
    } else if (organization !== undefined) {
      await load(organization);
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
