import { getRouteApi } from '@tanstack/react-router';

import { NoOrganization } from '@/components/states';
import { currentOrganization } from '@/lib/accounts';

import { UsageDashboard } from './usage-dashboard';
import { UsageFrame } from './usage-frame';

const Route = getRouteApi('/');

/** The dashboard of the organization in the address, or of the whole server when it has no accounts. */
export function UsagePage() {
  const { viewer } = Route.useLoaderData();
  const { org } = Route.useSearch();
  const organization = viewer && currentOrganization(viewer, org);
  if (viewer && !organization) {
    return (
      <UsageFrame viewer={viewer}>
        <NoOrganization viewer={viewer} />
      </UsageFrame>
    );
  }
  return <UsageDashboard viewer={viewer} organization={organization?.id} />;
}
