import { useState } from 'react';

import type { Option } from '@/components/ui/sentence';

import { Blank, Pick } from '@/components/ui/sentence';
import { organizationPath, useChange } from '@/lib/accounts';

import type { KeyRole, Membership } from '../../../contract';

import { Composer } from './composer';

const ROLES = [
  { value: 'reader', label: 'read', description: 'Downloads cached results' },
  { value: 'writer', label: 'read and write', description: 'Downloads and uploads cached results' },
] as const satisfies readonly Option<KeyRole>[];

type Scope = 'branch' | 'all';

const SCOPES = [
  { value: 'branch', label: 'the branch', description: 'Its pushes, schedules and manual runs' },
  {
    value: 'all',
    label: 'every workflow',
    description: 'Every branch and event, pull requests too',
  },
] as const satisfies readonly Option<Scope>[];

/** Lets the workflows of a repository into the cache. */
export function NewCiRule({
  organization,
  open,
  onClose,
}: {
  organization: Membership;
  open: boolean;
  onClose: () => void;
}) {
  const [repository, setRepository] = useState('');
  const [role, setRole] = useState<KeyRole>('writer');
  const [scope, setScope] = useState<Scope>('branch');
  const [branch, setBranch] = useState('main');
  const change = useChange();
  const name = repository.trim();
  return (
    <Composer
      label="Repository details"
      open={open}
      submit="Allow it"
      consequence={`Lets workflows of ${name} use the cache of ${organization.name}`}
      ready={/^[^\s/]+\/[^\s/]+$/u.test(name) && (scope === 'all' || branch.trim() !== '')}
      pending={change.isPending}
      onCancel={onClose}
      onSubmit={() => {
        change.mutate(
          {
            method: 'POST',
            path: `${organizationPath(organization.id)}/ci-rules`,
            body: { repository: name, role, branch: scope === 'all' ? null : branch.trim() },
            done: `${name} can use this cache`,
          },
          {
            onSuccess: () => {
              setRepository('');
              onClose();
            },
          },
        );
      }}
    >
      Let{' '}
      <Blank
        label="Repository"
        value={repository}
        placeholder="owner/name"
        onChange={setRepository}
        autoFocus
      />{' '}
      <Pick label="What its workflows can do" value={role} options={ROLES} onChange={setRole} />{' '}
      from <Pick label="Which workflows" value={scope} options={SCOPES} onChange={setScope} />
      {scope === 'branch' ? (
        <>
          {' '}
          <Blank label="Branch" value={branch} placeholder="main" onChange={setBranch} />
        </>
      ) : null}
    </Composer>
  );
}
