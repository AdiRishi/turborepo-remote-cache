import { createFileRoute } from '@tanstack/react-router';

import { AccountFrame } from '@/components/accounts/account-frame';
import { AccountPageError } from '@/components/accounts/account-page';
import { People } from '@/components/accounts/people';
import { PendingPage } from '@/components/pending-page';
import { loadAdminOrganization, OrganizationSearch, peopleQuery } from '@/lib/accounts';

export const Route = createFileRoute('/people')({
  validateSearch: OrganizationSearch,
  loaderDeps: ({ search }) => ({ org: search.org }),
  loader: async ({ context: { queryClient }, deps }) => {
    const page = await loadAdminOrganization(queryClient, deps.org);
    await queryClient.query(peopleQuery(page.organization.id));
    return page;
  },
  component: PeoplePage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function PeoplePage() {
  const { viewer, organization } = Route.useLoaderData();
  return (
    <AccountFrame viewer={viewer} organization={organization} className="pb-28">
      <People key={organization.id} viewer={viewer} organization={organization} />
    </AccountFrame>
  );
}
