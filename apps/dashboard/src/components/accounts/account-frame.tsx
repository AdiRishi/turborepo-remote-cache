import type { ReactNode } from 'react';

import { Link } from '@tanstack/react-router';
import { cn } from 'cn';

import { BrandMark } from '@/components/brand';
import { LiveDot } from '@/components/site-header';

import type { Membership, Viewer } from '../../../contract';

import { AccountMenu } from './account-menu';
import { OrganizationMenu } from './organization-menu';

const PAGES = [
  { to: '/', label: 'Usage', admin: false },
  { to: '/keys', label: 'Keys', admin: false },
  { to: '/people', label: 'People', admin: true },
  { to: '/activity', label: 'Activity', admin: true },
] as const;

function Pages({ organization, className }: { organization: Membership; className?: string }) {
  return (
    <nav aria-label={organization.name} className={className}>
      <ul className="flex items-center gap-0.5">
        {PAGES.filter(({ admin }) => !admin || organization.role === 'admin').map(
          ({ to, label }) => (
            <li key={to}>
              <Link
                to={to}
                search={{ org: organization.id }}
                activeOptions={{ exact: true, includeSearch: false }}
                className="block rounded-lg px-2.5 py-1 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              >
                {label}
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

/** The header and page of a signed-in person. */
export function AccountFrame({
  viewer,
  organization,
  updatedAt,
  actions,
  children,
  className,
}: {
  viewer: Viewer;
  organization: Membership | undefined;
  updatedAt?: number;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-5 sm:px-8">
          <Link
            to="/"
            search={{ org: organization?.id }}
            className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <BrandMark className="size-[22px]" />
          </Link>
          <span aria-hidden className="mr-1 ml-3.5 h-5 w-px rotate-[16deg] bg-border" />
          <OrganizationMenu viewer={viewer} organization={organization} />
          {organization ? (
            <Pages organization={organization} className="ml-3 max-md:hidden" />
          ) : null}
          <div className="ml-auto flex items-center gap-1.5">
            {updatedAt === undefined ? null : <LiveDot updatedAt={updatedAt} />}
            {actions}
            <AccountMenu viewer={viewer} />
          </div>
        </div>
        {organization ? (
          <Pages
            organization={organization}
            className="overflow-x-auto px-2.5 pb-2 sm:px-5.5 md:hidden"
          />
        ) : null}
      </header>
      <main className={cn('mx-auto max-w-6xl px-5 sm:px-8', className)}>{children}</main>
    </div>
  );
}
