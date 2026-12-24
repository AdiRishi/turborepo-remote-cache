import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { keysQuery } from '@/lib/accounts';

import type { Membership, Viewer } from '../../../contract';

import { GitHubActions } from './github-actions';
import { KeyRow } from './key-row';
import { NewKey } from './new-key';
import { PageTitle } from './page-title';

/** The keys that open an organization's cache. Admins see everyone's, and others see their own. */
export function Keys({ viewer, organization }: { viewer: Viewer; organization: Membership }) {
  const { data: keys } = useSuspenseQuery(keysQuery(organization));
  const [composing, setComposing] = useState(false);
  return (
    <>
      <PageTitle
        count={keys.length}
        unit={keys.length === 1 ? 'key' : 'keys'}
        description={`Turbo sends a key to open the cache of ${organization.name}. A person's key never does more than they can.`}
        action={{
          label: 'New key',
          onClick: () => {
            setComposing(true);
          },
        }}
      />
      <NewKey
        organization={organization}
        open={composing}
        onClose={() => {
          setComposing(false);
        }}
      />
      <ul aria-label="Keys" className="mt-12 border-t">
        {keys.map((key) => (
          <KeyRow key={key.id} entry={key} viewer={viewer} organization={organization} />
        ))}
      </ul>
      {keys.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">
          You have no keys here yet. Create one for each machine that runs turbo.
        </p>
      ) : null}
      {organization.role === 'admin' ? <GitHubActions organization={organization} /> : null}
    </>
  );
}
