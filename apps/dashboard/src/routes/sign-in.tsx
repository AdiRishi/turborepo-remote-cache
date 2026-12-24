import { createFileRoute, redirect } from '@tanstack/react-router';
import * as v from 'valibot';

import { AccountPageError } from '@/components/accounts/account-page';
import { SignIn } from '@/components/accounts/sign-in';
import { PendingPage } from '@/components/pending-page';
import { sessionQuery } from '@/lib/accounts';

const text = v.fallback(v.optional(v.string()), undefined);

export const Route = createFileRoute('/sign-in')({
  // The server adds these when it refuses someone. The description is then the account they used.
  validateSearch: v.object({
    error: text,
    error_description: v.fallback(
      v.optional(
        v.union([v.pipe(v.string(), v.email()), v.pipe(v.string(), v.regex(/^@[\w-]{1,60}$/u))]),
      ),
      undefined,
    ),
  }),
  loader: async ({ context: { queryClient } }) => {
    const session = await queryClient.query(sessionQuery);
    if (!session.accounts || session.viewer) {
      throw redirect({ to: '/' });
    }
    return { methods: session.signIn };
  },
  component: SignInPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function SignInPage() {
  const { methods } = Route.useLoaderData();
  const { error, error_description: account } = Route.useSearch();
  return <SignIn methods={methods} host={window.location.host} error={error} account={account} />;
}
