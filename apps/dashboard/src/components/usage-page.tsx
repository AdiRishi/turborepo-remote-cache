import { getRouteApi } from '@tanstack/react-router';

import { NoActivity, NoOrganization } from '@/components/states';
import { currentOrganization } from '@/lib/accounts';

import { DEFAULT_ORGANIZATION } from '../../contract';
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
        <NoOrganization email={viewer.email} />
      </UsageFrame>
    );
  }
  // Every cache token still belongs to the first organization, so the others have nothing to show.
  if (organization && organization.id !== DEFAULT_ORGANIZATION) {
    return (
      <UsageFrame viewer={viewer}>
        <NoActivity />
      </UsageFrame>
    );
  }
  return <UsageDashboard viewer={viewer} />;
}
