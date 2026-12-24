import { createFileRoute, redirect } from '@tanstack/react-router';

import { AccountFrame } from '@/components/accounts/account-frame';
import { AccountPageError } from '@/components/accounts/account-page';
import { Passkeys } from '@/components/accounts/passkeys';
import { PendingPage } from '@/components/pending-page';
import { currentOrganization, loadViewer, OrganizationSearch, passkeysQuery } from '@/lib/accounts';

export const Route = createFileRoute('/passkeys')({
  validateSearch: OrganizationSearch,
  loader: async ({ context: { queryClient } }) => {
    const viewer = await loadViewer(queryClient);
    if (!viewer?.passkeys) {
      throw redirect({ to: '/' });
    }
    await queryClient.query(passkeysQuery);
    return { viewer };
  },
  component: PasskeysPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function PasskeysPage() {
  const { viewer } = Route.useLoaderData();
  const { org } = Route.useSearch();
  return (
    <AccountFrame viewer={viewer} organization={currentOrganization(viewer, org)} className="pb-28">
      <Passkeys />
    </AccountFrame>
  );
}
