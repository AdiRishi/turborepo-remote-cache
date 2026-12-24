import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { Option } from '@/components/ui/sentence';

import { Blank, Pick, Value } from '@/components/ui/sentence';
import { toast } from '@/components/ui/toast';
import { createKey, useReloadAccounts } from '@/lib/accounts';

import type { KeyRole, Membership } from '../../../contract';

import { KEY_DAYS } from '../../../contract';
import { Composer } from './composer';
import { Reveal } from './reveal';

const ROLES = [
  { value: 'reader', label: 'reader', description: 'Downloads cached results' },
  { value: 'writer', label: 'writer', description: 'Downloads and uploads cached results' },
] as const satisfies readonly Option<KeyRole>[];

const FOREVER = 'until revoked';

/** Creates a key, and shows it once. */
export function NewKey({
  organization,
  open,
  onClose,
}: {
  organization: Membership;
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<KeyRole>(organization.role === 'reader' ? 'reader' : 'writer');
  const [owner, setOwner] = useState<'me' | 'organization'>('me');
  const [lasts, setLasts] = useState('90');
  const reloadAccounts = useReloadAccounts();
  const shared = owner === 'organization';
  const creation = useMutation({
    mutationFn: () =>
      createKey(organization.id, {
        shared,
        name: name.trim(),
        role,
        days: KEY_DAYS.find((days) => String(days) === lasts) ?? null,
      }),
    onSuccess: reloadAccounts,
    onError: (error) => {
      toast.error("That didn't work", { description: error.message });
    },
  });
  const close = () => {
    creation.reset();
    setName('');
    onClose();
  };
  if (creation.data !== undefined) {
    return (
      <Reveal
        label="New key"
        title={
          <>
            Here is <Value>{name.trim()}</Value>
          </>
        }
        secret={creation.data}
        noun="key"
        note="Set it as TURBO_TOKEN where you run turbo. Copy it now, because nothing can show it again."
        onDone={close}
      />
    );
  }
  const lifetimes: Option<string>[] = KEY_DAYS.map((days) => ({
    value: String(days),
    label: `${days} days`,
  }));
  return (
    <Composer
      label="Key details"
      open={open}
      submit="Create key"
      consequence={`Creates a key that opens the cache of ${organization.name}`}
      ready={name.trim() !== ''}
      pending={creation.isPending}
      onCancel={close}
      onSubmit={() => {
        creation.mutate();
      }}
    >
      A{' '}
      {organization.role === 'reader' ? (
        <Value>reader</Value>
      ) : (
        <Pick label="What the key can do" value={role} options={ROLES} onChange={setRole} />
      )}{' '}
      key called{' '}
      <Blank label="Key name" value={name} placeholder="laptop" onChange={setName} autoFocus /> for{' '}
      {organization.role === 'admin' ? (
        <Pick
          label="Who the key belongs to"
          value={owner}
          options={[
            { value: 'me', label: 'me', description: 'Ends when you leave the organization' },
            {
              value: 'organization',
              label: organization.name,
              description: 'For CI, and outlives whoever made it',
            },
          ]}
          onChange={(next) => {
            setOwner(next);
            if (next === 'me' && lasts === FOREVER) {
              setLasts('90');
            }
          }}
        />
      ) : (
        <Value>me</Value>
      )}
      , lasting{' '}
      <Pick
        label="How long the key lasts"
        value={lasts}
        options={shared ? [...lifetimes, { value: FOREVER, label: FOREVER }] : lifetimes}
        onChange={setLasts}
      />
    </Composer>
  );
}
