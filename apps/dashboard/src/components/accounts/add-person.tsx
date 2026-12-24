import { useState } from 'react';

import { Blank, Pick } from '@/components/ui/sentence';
import { articleFor, organizationPath, ROLE_OPTIONS, useChange } from '@/lib/accounts';

import type { Membership, Role } from '../../../contract';

import { Composer } from './composer';

/** Adds someone to an organization by the address their company gave them. */
export function AddPerson({
  organization,
  open,
  onClose,
}: {
  organization: Membership;
  open: boolean;
  onClose: () => void;
}) {
  const change = useChange();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('reader');
  return (
    <Composer
      label="Person details"
      open={open}
      submit="Add to organization"
      consequence={`Gives ${email.trim()} access to ${organization.name}`}
      ready={/^\S+@\S+\.\S+$/u.test(email.trim())}
      pending={change.isPending}
      onCancel={onClose}
      onSubmit={() => {
        change.mutate(
          {
            method: 'POST',
            path: `${organizationPath(organization.id)}/people`,
            body: { email: email.trim(), role },
            done: `${email.trim()} added`,
          },
          {
            onSuccess: () => {
              onClose();
              setEmail('');
            },
          },
        );
      }}
    >
      Add{' '}
      <Blank
        label="Email address"
        value={email}
        placeholder="name@example.com"
        onChange={setEmail}
        autoFocus
      />{' '}
      as {articleFor(role)}{' '}
      <Pick label="New person's role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
    </Composer>
  );
}
