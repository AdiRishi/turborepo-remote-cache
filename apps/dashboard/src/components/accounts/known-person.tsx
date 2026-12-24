import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';

import { Value } from '@/components/ui/sentence';
import { toast } from '@/components/ui/toast';
import { postJson, useReloadAccounts } from '@/lib/accounts';

import type { Invitation, Viewer } from '../../../contract';

import { Door } from './door';
import { DoorButton } from './door-buttons';
import { describeInvitation } from './new-person';

/** For someone who is signed in, and gets something more. */
export function KnownPerson({
  invitation,
  ticket,
  viewer,
  host,
}: {
  invitation: Invitation;
  ticket: string;
  viewer: Viewer;
  host: string;
}) {
  const navigate = useNavigate();
  const reloadAccounts = useReloadAccounts();
  const joining = useMutation({
    mutationFn: () => postJson('/api/auth/join', { ticket }),
    onSuccess: async () => {
      await reloadAccounts();
      await navigate({ to: '/' });
    },
    onError: (error) => {
      toast.error("That didn't work", { description: error.message });
    },
  });
  const { verb, place, advice } = describeInvitation(invitation, host);
  return (
    <Door
      long
      title={
        <>
          {verb} <Value>{place}</Value>
          <br />
          as <Value>{viewer.name}</Value>
        </>
      }
      advice={advice}
    >
      <DoorButton
        disabled={joining.isPending}
        data-agent-confirm={`Gives ${viewer.name} access to ${place}`}
        onClick={() => {
          joining.mutate();
        }}
      >
        {verb} {place}
      </DoorButton>
    </Door>
  );
}
