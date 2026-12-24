import { createFileRoute } from '@tanstack/react-router';

import { AccountFrame } from '@/components/accounts/account-frame';
import { AccountPageError } from '@/components/accounts/account-page';
import { Activity } from '@/components/accounts/activity';
import { PendingPage } from '@/components/pending-page';
import { activityQuery, loadAdminOrganization, OrganizationSearch } from '@/lib/accounts';

export const Route = createFileRoute('/activity')({
  validateSearch: OrganizationSearch,
  loaderDeps: ({ search }) => ({ org: search.org }),
  loader: async ({ context: { queryClient }, deps }) => {
    const page = await loadAdminOrganization(queryClient, deps.org);
    await queryClient.query(activityQuery(page.organization.id));
    return page;
  },
  component: ActivityPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function ActivityPage() {
  const { viewer, organization } = Route.useLoaderData();
  return (
    <AccountFrame viewer={viewer} organization={organization} className="pb-28">
      <Activity key={organization.id} organization={organization} />
    </AccountFrame>
  );
}
