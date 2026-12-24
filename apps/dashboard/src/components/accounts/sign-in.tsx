import { cn } from 'cn';
import { useId, useState } from 'react';

import { Lockup } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Sentence, Value } from '@/components/ui/sentence';

/** The brand mark, large enough to run off the page. Its arc turns while the browser leaves for the provider. */
function Emblem({ turning }: { turning: boolean }) {
  const gradient = useId();
  const paint = `url(#${gradient})`;
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-[52%] h-[128vh] max-h-[76rem] w-auto -translate-y-1/2 max-lg:top-auto max-lg:-bottom-[34vh] max-lg:left-1/2 max-lg:h-[78vh] max-lg:-translate-x-1/2 max-lg:translate-y-0"
    >
      <defs>
        <linearGradient id={gradient} x1="20" y1="4" x2="4" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--brand-from)" />
          <stop offset="1" stopColor="var(--brand-to)" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="4.8" fill="none" stroke="currentColor" strokeWidth="3.1" />
      <g className={cn('origin-center', turning && 'motion-safe:animate-replay')}>
        <path
          d="M16.557 4.707A8.6 8.6 0 1 1 6.026 5.814"
          fill="none"
          stroke={paint}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M8.184 3.73L4.289 4.015L7.763 7.612Z"
          fill={paint}
          stroke={paint}
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

const refusal = (error: string, email: string | undefined, provider: string) => {
  switch (error) {
    case 'domain_not_allowed':
      return {
        problem: "can't sign in here",
        advice: `This server doesn't accept that address. Sign in with your work account, or ask an admin to allow its domain.`,
      };
    case 'not_invited':
      return {
        problem: "hasn't been added yet",
        advice:
          'Only people an admin has added can sign in here. Ask an admin to add this address.',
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
        problem: email ? "couldn't sign in" : "Sign-in didn't finish",
        advice: `Something went wrong between this server and ${provider}. Try again, and ask an admin to check the server's logs if it keeps happening.`,
      };
  }
};

export function SignIn({
  provider,
  inviteOnly,
  host,
  error,
  email,
}: {
  provider: string;
  /** Whether an admin has to add people before they can sign in. */
  inviteOnly: boolean;
  host: string;
  /** Why the last attempt failed, as the server put it in the address. */
  error?: string;
  email?: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const refused = error === undefined ? undefined : refusal(error, email, provider);
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <Emblem turning={leaving} />
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center px-5 sm:px-8">
        <Lockup className="h-[18px] w-auto" />
      </header>
      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-[14vh] sm:px-8 lg:justify-center lg:pt-0 lg:pb-32">
        {refused ? (
          <Sentence
            as="h1"
            className="text-[clamp(2rem,4.4vw,3.5rem)] leading-[1.06] tracking-[-0.045em] wrap-anywhere lg:max-w-[52%]"
          >
            {email ? (
              <>
                <Value>
                  {email.slice(0, email.lastIndexOf('@'))}
                  <wbr />
                  {email.slice(email.lastIndexOf('@'))}
                </Value>
                <br />
              </>
            ) : null}
            {refused.problem}
          </Sentence>
        ) : (
          <Sentence
            as="h1"
            className="text-[clamp(2.25rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.045em] wrap-anywhere lg:max-w-[52%]"
          >
            Sign in to
            <br />
            <Value>{host}</Value>
          </Sentence>
        )}
        <p className="mt-6 max-w-[42ch] text-balance text-muted-foreground">
          {refused
            ? refused.advice
            : inviteOnly
              ? 'Only people an admin has added can sign in.'
              : 'New people can read from the cache until an admin changes their role.'}
        </p>
        {/* A real form, so the browser follows the server's redirect to the provider. */}
        <form
          method="post"
          action="/api/auth/sign-in"
          className="mt-9"
          onSubmit={() => {
            setLeaving(true);
          }}
        >
          <Button type="submit" size="lg" className="h-12 rounded-xl px-6 text-base">
            {refused ? 'Try another account' : `Continue with ${provider}`}
          </Button>
        </form>
      </main>
    </div>
  );
}
