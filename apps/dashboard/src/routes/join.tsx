import { createFileRoute, redirect } from '@tanstack/react-router';

import { AccountPageError } from '@/components/accounts/account-page';
import { Join } from '@/components/accounts/join';
import { PendingPage } from '@/components/pending-page';
import { sessionQuery } from '@/lib/accounts';

export const Route = createFileRoute('/join')({
  loader: async ({ context: { queryClient } }) => {
    const session = await queryClient.query(sessionQuery);
    if (!session.accounts || session.signIn.kind === 'company') {
      throw redirect({ to: '/' });
    }
    return { methods: session.signIn, viewer: session.viewer };
  },
  component: JoinPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function JoinPage() {
  const { methods, viewer } = Route.useLoaderData();
  // Browsers never send the part after `#`, so an invitation's secret stays out of the server's logs.
  return (
    <Join
      methods={methods}
      viewer={viewer}
      host={window.location.host}
      ticket={window.location.hash.slice(1)}
    />
  );
}
