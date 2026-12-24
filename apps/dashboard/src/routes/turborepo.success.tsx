import { createFileRoute, Link, redirect } from '@tanstack/react-router';

import { AccountPageError } from '@/components/accounts/account-page';
import { Door } from '@/components/accounts/door';
import { DoorButton } from '@/components/accounts/door-buttons';
import { PendingPage } from '@/components/pending-page';
import { Value } from '@/components/ui/sentence';
import { loadViewer } from '@/lib/accounts';

/** Where `turbo login` sends the browser once it has its key. */
export const Route = createFileRoute('/turborepo/success')({
  loader: async ({ context: { queryClient } }) => {
    if (!(await loadViewer(queryClient))) {
      throw redirect({ to: '/' });
    }
  },
  component: SuccessPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function SuccessPage() {
  return (
    <Door
      title={
        <>
          <Value>turbo</Value>
          <br />
          is signed in
        </>
      }
      advice="You can close this page and go back to your terminal."
    >
      <DoorButton variant="outline" render={<Link to="/keys" />}>
        See your keys
      </DoorButton>
    </Door>
  );
}
