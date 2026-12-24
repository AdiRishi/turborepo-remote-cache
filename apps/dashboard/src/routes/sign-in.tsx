import { createFileRoute, redirect } from '@tanstack/react-router';
import * as v from 'valibot';

import { AccountPageError } from '@/components/accounts/account-page';
import { SignIn } from '@/components/accounts/sign-in';
import { PendingPage } from '@/components/pending-page';
import { Destination, sessionQuery } from '@/lib/accounts';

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
    next: v.fallback(v.optional(Destination), undefined),
  }),
  loaderDeps: ({ search }) => ({ next: search.next }),
  loader: async ({ context: { queryClient }, deps }) => {
    const session = await queryClient.query(sessionQuery);
    if (!session.accounts || session.viewer) {
      throw redirect({ href: deps.next ?? '/' });
    }
    return { methods: session.signIn };
  },
  component: SignInPage,
  pendingComponent: PendingPage,
  errorComponent: AccountPageError,
});

function SignInPage() {
  const { methods } = Route.useLoaderData();
  const { error, error_description: account, next } = Route.useSearch();
  return (
    <SignIn
      methods={methods}
      host={window.location.host}
      error={error}
      account={account}
      next={next}
    />
  );
}
