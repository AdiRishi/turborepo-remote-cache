import { createFileRoute, redirect } from '@tanstack/react-router';
import * as v from 'valibot';

import { AccountPageError } from '@/components/accounts/account-page';
import { SignIn } from '@/components/accounts/sign-in';
import { PendingPage } from '@/components/pending-page';
import { sessionQuery } from '@/lib/accounts';

const text = v.fallback(v.optional(v.string()), undefined);

export const Route = createFileRoute('/sign-in')({
  // The server adds these when it refuses someone. The description is then the address they used.
  validateSearch: v.object({
    error: text,
    error_description: v.fallback(v.optional(v.pipe(v.string(), v.email())), undefined),
  }),
  loader: async ({ context: { queryClient } }) => {
    const session = await queryClient.query(sessionQuery);
    if (!session.accounts || session.viewer) {
      throw redirect({ to: '/' });
    }
    return { provider: session.provider, inviteOnly: session.inviteOnly };
  },
  component: SignInPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function SignInPage() {
  const { provider, inviteOnly } = Route.useLoaderData();
  const { error, error_description: email } = Route.useSearch();
  return (
    <SignIn
      provider={provider}
      inviteOnly={inviteOnly}
      host={window.location.host}
      error={error}
      email={email}
    />
  );
}
