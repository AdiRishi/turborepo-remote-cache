import { createFileRoute, redirect } from '@tanstack/react-router';

import { AccountFrame } from '@/components/accounts/account-frame';
import { AccountPageError } from '@/components/accounts/account-page';
import { Keys } from '@/components/accounts/keys';
import { PendingPage } from '@/components/pending-page';
import { currentOrganization, keysQuery, loadViewer, OrganizationSearch } from '@/lib/accounts';

export const Route = createFileRoute('/keys')({
  validateSearch: OrganizationSearch,
  loaderDeps: ({ search }) => ({ org: search.org }),
  loader: async ({ context: { queryClient }, deps }) => {
    const viewer = await loadViewer(queryClient);
    const organization = viewer && currentOrganization(viewer, deps.org);
    if (!viewer || !organization) {
      throw redirect({ to: '/' });
    }
    await queryClient.query(keysQuery(organization));
    return { viewer, organization };
  },
  component: KeysPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function KeysPage() {
  const { viewer, organization } = Route.useLoaderData();
  return (
    <AccountFrame viewer={viewer} organization={organization} className="pb-28">
      <Keys key={organization.id} viewer={viewer} organization={organization} />
    </AccountFrame>
  );
}
