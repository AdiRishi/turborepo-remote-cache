import { createFileRoute, redirect } from '@tanstack/react-router';

import { AccountFrame } from '@/components/accounts/account-frame';
import { AccountPageError } from '@/components/accounts/account-page';
import { Server } from '@/components/accounts/server';
import { PendingPage } from '@/components/pending-page';
import { currentOrganization, loadViewer, OrganizationSearch, serverQuery } from '@/lib/accounts';

export const Route = createFileRoute('/server')({
  validateSearch: OrganizationSearch,
  loader: async ({ context: { queryClient } }) => {
    const viewer = await loadViewer(queryClient);
    if (!viewer?.serverAdmin) {
      throw redirect({ to: '/' });
    }
    await queryClient.query(serverQuery);
    return { viewer };
  },
  component: ServerPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function ServerPage() {
  const { viewer } = Route.useLoaderData();
  const { org } = Route.useSearch();
  return (
    <AccountFrame viewer={viewer} organization={currentOrganization(viewer, org)} className="pb-28">
      <Server viewer={viewer} />
    </AccountFrame>
  );
}
