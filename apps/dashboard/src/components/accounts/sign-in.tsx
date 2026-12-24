import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { Value } from '@/components/ui/sentence';
import { usePasskeySignIn } from '@/lib/passkeys';

import type { SignInMethods } from '../../../contract';

import { Door } from './door';
import { DoorButton, ProviderForm } from './door-buttons';

const waysToJoin = ({ github, passkeys }: Extract<SignInMethods, { kind: 'personal' }>) =>
  [github && 'use GitHub', passkeys && 'use a passkey'].filter(Boolean).join(' or ');

const refusal = (error: string, account: string | undefined, methods: SignInMethods) => {
  const provider = methods.kind === 'company' ? methods.provider : 'GitHub';
  switch (error) {
    case 'domain_not_allowed':
      return {
        problem: "can't sign in here",
        advice: `This server doesn't accept that address. Sign in with your work account, or ask an admin to allow its domain.`,
      };
    case 'not_invited':
      return methods.kind === 'company'
        ? {
            problem: "hasn't been added yet",
            advice:
              'Only people an admin has added can sign in here. Ask an admin to add this address.',
          }
        : {
            problem: "hasn't been invited",
            advice: `Ask an admin of this server for an invitation link. Open it, then ${waysToJoin(methods)}.`,
          };
    case 'email_not_verified':
      return {
        problem: "isn't verified yet",
        advice: `${provider} hasn't confirmed that this address is yours. Verify it there, then try again.`,
      };
    case 'blocked':
      return {
        problem: 'is blocked',
        advice: 'An admin of this server blocked this account. Ask them to unblock it.',
      };
    default:
      return {
        problem: account ? "couldn't sign in" : "Sign-in didn't finish",
        advice: `Something went wrong between this server and ${provider}. Try again, and ask an admin to check the server's logs if it keeps happening.`,
      };
  }
};

/** An address breaks before its domain when it doesn't fit on one line. */
function Account({ children }: { children: string }) {
  const domain = Math.max(children.lastIndexOf('@'), 0);
  return (
    <>
      <Value>
        {children.slice(0, domain)}
        <wbr />
        {children.slice(domain)}
      </Value>
      <br />
    </>
  );
}

function PersonalChoices({
  methods,
  next,
  onLeave,
}: {
  methods: Extract<SignInMethods, { kind: 'personal' }>;
  next: string | undefined;
  onLeave: () => void;
}) {
  const signIn = usePasskeySignIn();
  return (
    <>
      {methods.passkeys ? (
        <DoorButton
          disabled={signIn.isPending}
          onClick={() => {
            signIn.mutate({ next });
          }}
        >
          Use a passkey
        </DoorButton>
      ) : null}
      {methods.github ? (
        <ProviderForm
          action="/api/auth/github"
          label="Continue with GitHub"
          next={next}
          variant={methods.passkeys ? 'outline' : 'default'}
          onLeave={onLeave}
        />
      ) : null}
      {methods.setup ? (
        <p className="w-full pt-3 text-sm text-muted-foreground">
          Is this your server?{' '}
          <Link
            to="/join"
            className="rounded-sm font-medium text-foreground underline decoration-foreground/45 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Use your setup code
          </Link>
        </p>
      ) : null}
    </>
  );
}

const welcome = (methods: SignInMethods) => {
  if (methods.kind === 'personal') {
    return 'New people join with an invitation link from an admin.';
  }
  return methods.inviteOnly
    ? 'Only people an admin has added can sign in.'
    : 'New people can read from the cache until an admin changes their role.';
};

export function SignIn({
  methods,
  host,
  error,
  account,
  next,
}: {
  methods: SignInMethods;
  host: string;
  /** Why the last attempt failed, as the server put it in the address. */
  error?: string;
  /** Who tried: an email address or `@username`. */
  account?: string;
  /** The page to open once they are in, when it isn't the dashboard. */
  next?: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    setLeaving(true);
  };
  // Someone with a passkey has no address or username to show.
  const nameless = methods.kind === 'personal' && (error === 'blocked' || error === 'not_invited');
  const who = account ?? (nameless ? 'This passkey' : undefined);
  const refused = error === undefined ? undefined : refusal(error, who, methods);
  return (
    <Door
      leaving={leaving}
      long={refused !== undefined}
      title={
        refused ? (
          <>
            {who ? <Account>{who}</Account> : null}
            {refused.problem}
          </>
        ) : (
          <>
            Sign in to
            <br />
            <Value>{host}</Value>
          </>
        )
      }
      advice={refused ? refused.advice : welcome(methods)}
    >
      {methods.kind === 'company' ? (
        <ProviderForm
          action="/api/auth/sign-in"
          next={next}
          label={refused ? 'Try another account' : `Continue with ${methods.provider}`}
          onLeave={leave}
        />
      ) : (
        <PersonalChoices methods={methods} next={next} onLeave={leave} />
      )}
    </Door>
  );
}
