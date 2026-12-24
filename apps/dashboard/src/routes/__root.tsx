import type { QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import { createAgent, registerTools } from '@ui-sdk/react/agent';
import { Preferences } from '@ui-sdk/react/preferences';
import { useEffect } from 'react';

import { Toaster } from '@/components/ui/toast';
import { colorScheme } from '@/lib/theme';

import stylesheet from '../styles.css?url';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'color-scheme', content: 'light dark' },
      { title: 'Turborepo Remote Cache' },
    ],
    links: [
      { rel: 'stylesheet', href: stylesheet },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  shellComponent: RootDocument,
  component: Root,
});

function Root() {
  // Browser agents that support WebMCP can read and operate the page's controls. The bridge refuses the ones
  // marked `data-agent-confirm`, which change who has access, because nothing here can ask the person.
  useEffect(() => registerTools(createAgent(), { allow: () => true }), []);
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-dashboard data-color-scheme="system" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <Preferences preferences={[colorScheme]}>{children}</Preferences>
        <Scripts />
      </body>
    </html>
  );
}
