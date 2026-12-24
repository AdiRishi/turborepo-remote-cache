import { createFileRoute, redirect } from '@tanstack/react-router';
import * as v from 'valibot';

import { AccountPageError } from '@/components/accounts/account-page';
import { ApproveTurbo, NotFromTurbo } from '@/components/accounts/approve-turbo';
import { PendingPage } from '@/components/pending-page';
import { loadViewer } from '@/lib/accounts';
import { TurboCallback } from '@/lib/turbo-login';

const text = v.fallback(v.optional(v.string()), undefined);

/** Where `turbo login` sends the browser, to ask for a key. */
export const Route = createFileRoute('/turborepo/token')({
  validateSearch: v.object({ redirect_uri: text, state: text }),
  loader: async ({ context: { queryClient }, location }) => {
    const viewer = await loadViewer(queryClient, location.href);
    if (!viewer || viewer.organizations.length === 0) {
      throw redirect({ to: '/' });
    }
    return { viewer };
  },
  component: TokenPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function TokenPage() {
  const { viewer } = Route.useLoaderData();
  const { redirect_uri: address, state } = Route.useSearch();
  const callback = v.safeParse(TurboCallback, address);
  return callback.success ? (
    <ApproveTurbo viewer={viewer} callback={callback.output} state={state} />
  ) : (
    <NotFromTurbo />
  );
}
