import { useState } from 'react';

import { Blank, Value } from '@/components/ui/sentence';
import { articleFor } from '@/lib/accounts';
import { usePasskeyCreation, usePasskeySignIn } from '@/lib/passkeys';

import type { Invitation, SignInMethods } from '../../../contract';

import { Door } from './door';
import { DoorButton, ProviderForm } from './door-buttons';

export type PersonalMethods = Extract<SignInMethods, { kind: 'personal' }>;

export const describeInvitation = (invitation: Invitation, host: string) =>
  invitation.kind === 'setup'
    ? {
        verb: 'Set up',
        place: host,
        advice: 'You will be a server admin, who manages everyone and everything on this server.',
      }
    : {
        verb: 'Join',
        place: invitation.organization,
        advice: `${invitation.invitedBy} invited you as ${articleFor(invitation.role)} ${invitation.role}.`,
      };

/** For someone who has no account on this server yet. */
export function NewPerson({
  invitation,
  ticket,
  methods,
  host,
}: {
  invitation: Invitation;
  ticket: string;
  methods: PersonalMethods;
  host: string;
}) {
  const [name, setName] = useState(invitation.kind === 'invitation' ? invitation.name : '');
  const [leaving, setLeaving] = useState(false);
  const creation = usePasskeyCreation();
  const signIn = usePasskeySignIn();
  const { verb, place, advice } = describeInvitation(invitation, host);
  return (
    <Door
      leaving={leaving}
      long
      title={
        <>
          {verb} <Value>{place}</Value>
          {methods.passkeys ? (
            <>
              <br />
              as <Blank label="Your name" value={name} placeholder="your name" onChange={setName} />
            </>
          ) : null}
        </>
      }
      advice={
        <>
          {advice}
          {methods.passkeys && methods.github ? ' With GitHub, your name comes from there.' : null}
        </>
      }
    >
      {methods.passkeys ? (
        <DoorButton
          disabled={name.trim() === '' || creation.isPending}
          data-agent-confirm={`Creates a passkey, and an account for you on ${host}`}
          onClick={() => {
            creation.mutate({ ticket, name: name.trim() });
          }}
        >
          Create a passkey
        </DoorButton>
      ) : null}
      {methods.github ? (
        <ProviderForm
          action="/api/auth/github"
          label="Continue with GitHub"
          ticket={ticket}
          variant={methods.passkeys ? 'outline' : 'default'}
          onLeave={() => {
            setLeaving(true);
          }}
        />
      ) : null}
      {methods.passkeys ? (
        <DoorButton
          variant="ghost"
          className="-ml-3 px-3 text-sm text-muted-foreground"
          disabled={signIn.isPending}
          onClick={() => {
            signIn.mutate({ ticket });
          }}
        >
          I already have a passkey here
        </DoorButton>
      ) : null}
    </Door>
  );
}
