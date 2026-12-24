import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { readTicket } from '@/lib/accounts';

import type { Viewer } from '../../../contract';
import type { PersonalMethods } from './new-person';

import { Door } from './door';
import { DoorButton } from './door-buttons';
import { KnownPerson } from './known-person';
import { NewPerson } from './new-person';
import { SetupCode } from './setup-code';

function Unusable({ setup, onRetry }: { setup: boolean; onRetry: () => void }) {
  return (
    <Door
      long
      title={setup ? "That code doesn't work" : "This link doesn't work any more"}
      advice={
        setup
          ? 'Check it against SETUP_CODE in the server’s settings. Each code works once, so set a new one if it was used before.'
          : 'Each link works once, for a week. Ask whoever sent it for another.'
      }
    >
      {setup ? (
        <DoorButton onClick={onRetry}>Try again</DoorButton>
      ) : (
        <DoorButton render={<Link to="/sign-in" />}>Go to sign in</DoorButton>
      )}
    </Door>
  );
}

/** Where an invitation link and the setup code lead. */
export function Join({
  methods,
  viewer,
  host,
  ticket: linked,
}: {
  methods: PersonalMethods;
  viewer: Viewer | null;
  host: string;
  /** The secret in the link, or empty for someone who has the setup code. */
  ticket: string;
}) {
  const [code, setCode] = useState('');
  const ticket = linked === '' ? code : linked;
  const {
    data: invitation,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['ticket', ticket],
    queryFn: () => readTicket(ticket),
    enabled: ticket !== '',
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (ticket === '') {
    return <SetupCode host={host} onSubmit={setCode} />;
  }
  if (isPending) {
    return null;
  }
  if (isError) {
    return (
      <Door
        long
        title="The server didn't answer"
        advice="Nothing was used up. Try again in a moment."
      >
        <DoorButton onClick={() => void refetch()}>Try again</DoorButton>
      </Door>
    );
  }
  if (!invitation) {
    return (
      <Unusable
        setup={linked === ''}
        onRetry={() => {
          setCode('');
        }}
      />
    );
  }
  const shared = { invitation, ticket, host };
  return viewer ? (
    <KnownPerson {...shared} viewer={viewer} />
  ) : (
    <NewPerson {...shared} methods={methods} />
  );
}
