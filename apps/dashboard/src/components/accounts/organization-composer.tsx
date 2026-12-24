import { useState } from 'react';

import { Blank, Value } from '@/components/ui/sentence';
import { organizationPath, useChange } from '@/lib/accounts';

import { Composer } from './composer';

interface Organization {
  id: string;
  name: string;
}

/** Creates an organization, or renames one. */
export function OrganizationComposer({
  renaming,
  open,
  onClose,
}: {
  /** The organization to rename. Without one, the sentence creates a new one. */
  renaming: Organization | undefined;
  open: boolean;
  onClose: () => void;
}) {
  const change = useChange();
  const [name, setName] = useState('');
  const title = name.trim();
  return (
    <Composer
      label="Organization details"
      open={open}
      submit={renaming ? 'Save the new name' : 'Create organization'}
      consequence={renaming ? `Renames ${renaming.name}` : 'Creates an organization'}
      ready={title !== '' && title !== renaming?.name}
      pending={change.isPending}
      onCancel={onClose}
      onSubmit={() => {
        change.mutate(
          renaming
            ? {
                method: 'PATCH',
                path: organizationPath(renaming.id),
                body: { name: title },
                done: `${renaming.name} is now ${title}`,
              }
            : {
                method: 'POST',
                path: '/api/organizations',
                body: { name: title },
                done: `${title} created`,
              },
          {
            onSuccess: () => {
              setName('');
              onClose();
            },
          },
        );
      }}
    >
      {renaming ? (
        <>
          Rename <Value>{renaming.name}</Value> to{' '}
        </>
      ) : (
        'Create an organization called '
      )}
      <Blank
        label="Organization name"
        value={name}
        placeholder="Acme Web"
        onChange={setName}
        autoFocus
      />
    </Composer>
  );
}
