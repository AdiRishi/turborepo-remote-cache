import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { Blank, Pick, Value } from '@/components/ui/sentence';
import { toast } from '@/components/ui/toast';
import { articleFor, createInvitation, ROLE_OPTIONS, useReloadAccounts } from '@/lib/accounts';

import type { Membership, Role } from '../../../contract';

import { Composer } from './composer';
import { Reveal } from './reveal';

/** Invites someone to a personal server, and shows the link to send them. */
export function Invite({
  organization,
  open,
  onClose,
}: {
  organization: Membership;
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('reader');
  const reloadAccounts = useReloadAccounts();
  const invitation = useMutation({
    mutationFn: () => createInvitation(organization.id, { name: name.trim(), role }),
    onSuccess: reloadAccounts,
    onError: (error) => {
      toast.error("That didn't work", { description: error.message });
    },
  });
  const close = () => {
    invitation.reset();
    setName('');
    onClose();
  };
  if (invitation.data !== undefined) {
    return (
      <Reveal
        label="Invitation link"
        title={
          <>
            Send <Value>{name.trim()}</Value> this link
          </>
        }
        secret={invitation.data}
        noun="link"
        note="It lets one person in, within a week. Copy it now, because nothing can show it again."
        onDone={close}
      />
    );
  }
  return (
    <Composer
      label="Invitation details"
      open={open}
      submit="Create a link"
      consequence={`Creates a link that gives someone access to ${organization.name}`}
      ready={name.trim() !== ''}
      pending={invitation.isPending}
      onCancel={close}
      onSubmit={() => {
        invitation.mutate();
      }}
    >
      Invite{' '}
      <Blank label="Their name" value={name} placeholder="someone" onChange={setName} autoFocus />{' '}
      as {articleFor(role)}{' '}
      <Pick label="New person's role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
    </Composer>
  );
}
