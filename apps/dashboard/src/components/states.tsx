import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { DatabaseZap, Radio, TriangleAlert, UserRoundX } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';

import type { Viewer } from '../../contract';

const DOCS_URL = 'https://turborepo-remote-cache.dev/dashboard';

function Notice({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <Empty className="py-20 sm:py-28">
      <EmptyHeader className="max-w-[52ch]">
        <EmptyMedia
          variant="icon"
          className="size-10 rounded-xl [&_svg:not([class*='size-'])]:size-5"
        >
          <Icon aria-hidden />
        </EmptyMedia>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-balance sm:text-3xl">
          {title}
        </h1>
        <EmptyDescription className="text-base text-pretty">{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="max-w-xl">{children}</EmptyContent>
    </Empty>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
      {children}
    </code>
  );
}

function DocsLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="font-medium text-foreground underline underline-offset-4">
      {children}
    </a>
  );
}

export function StatsDisabled() {
  return (
    <Notice
      icon={DatabaseZap}
      title="Usage stats are off"
      description={
        <>
          This server records cache activity in a database, and it hasn't found one. On Cloudflare,
          bind a D1 database as <Code>STATS_DB</Code>. On other platforms, configure Nitro's{' '}
          <Code>database</Code> option. The cache works the same either way.
        </>
      }
    >
      <DocsLink href={DOCS_URL}>Set up the dashboard</DocsLink>
    </Notice>
  );
}

export function NoActivity({ accounts }: { accounts: boolean }) {
  const origin = typeof window === 'undefined' ? 'https://your-server' : window.location.origin;
  return (
    <Notice
      icon={Radio}
      title="No cache activity yet"
      description={
        <>
          Stats appear after <Code>turbo</Code> uses this server. Point it here with{' '}
          {accounts ? 'a key from the Keys page' : 'your token'} and a team, then run any task:
        </>
      }
    >
      <pre className="w-full overflow-x-auto rounded-lg border bg-muted p-4 text-left font-mono text-sm leading-relaxed text-foreground">
        {`TURBO_API=${origin} \\
TURBO_TOKEN=<your ${accounts ? 'key' : 'token'}> \\
TURBO_TEAM=team_example \\
turbo run build`}
      </pre>
      <DocsLink href="https://turborepo-remote-cache.dev/connect-turbo">Connect turbo</DocsLink>
    </Notice>
  );
}

export function NoOrganization({ viewer }: { viewer: Viewer }) {
  return (
    <Notice
      icon={UserRoundX}
      title="You're not in an organization"
      description={
        <>
          Ask an admin of this server to add{' '}
          {viewer.account.includes('@') ? <Code>{viewer.account}</Code> : 'you'}. This page shows
          their cache as soon as they do.
        </>
      }
    >
      {null}
    </Notice>
  );
}

export function PageError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Notice
      icon={TriangleAlert}
      title="This page didn't load"
      description={error instanceof Error ? error.message : 'The request failed.'}
    >
      <Button variant="outline" onClick={onRetry}>
        Load it again
      </Button>
    </Notice>
  );
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Notice
      icon={TriangleAlert}
      title="The stats didn't load"
      description={`${error instanceof Error ? error.message : 'The stats request failed'}. The cache keeps working while the stats are unavailable.`}
    >
      <Button variant="outline" onClick={onRetry}>
        Load the stats again
      </Button>
    </Notice>
  );
}

export function Loading() {
  return (
    <div className="pt-6 pb-28" aria-busy="true" aria-label="Loading">
      <Skeleton className="ml-auto h-8 w-50 rounded-full" />
      <Skeleton className="mt-10 h-28 w-[min(20rem,80%)]" />
      <Skeleton className="mt-7 h-6 w-48" />
      <Skeleton className="mt-6 h-72 w-full" />
      <div className="mt-10 grid grid-cols-2 gap-x-12 gap-y-7 sm:grid-cols-4">
        {['cached', 'hits', 'per-run', 'runs'].map((figure) => (
          <Skeleton key={figure} className="h-16" />
        ))}
      </div>
    </div>
  );
}
