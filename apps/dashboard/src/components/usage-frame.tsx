import type { ReactNode } from 'react';

import { getRouteApi } from '@tanstack/react-router';

import { AccountFrame } from '@/components/accounts/account-frame';
import { SiteHeader } from '@/components/site-header';
import { currentOrganization } from '@/lib/accounts';

import type { Viewer } from '../../contract';

const Route = getRouteApi('/');

/** The page around the dashboard: the signed-in header, or the plain one when the server has no accounts. */
export function UsageFrame({
  viewer,
  updatedAt,
  actions,
  children,
}: {
  viewer?: Viewer | null;
  updatedAt?: number;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { org } = Route.useSearch();
  if (viewer) {
    return (
      <AccountFrame
        viewer={viewer}
        organization={currentOrganization(viewer, org)}
        updatedAt={updatedAt}
        actions={actions}
      >
        {children}
      </AccountFrame>
    );
  }
  return (
    <div className="min-h-dvh">
      <SiteHeader updatedAt={updatedAt} actions={actions} />
      <main className="mx-auto max-w-6xl px-5 sm:px-8">{children}</main>
    </div>
  );
}
