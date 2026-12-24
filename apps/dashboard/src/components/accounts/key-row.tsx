import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { organizationPath, useChange } from '@/lib/accounts';
import { formatAge } from '@/lib/format';

import type { Key, Membership, Viewer } from '../../../contract';

import { Confirm } from './confirm';

const DAY = 86_400_000;

const lifetime = (expiresAt: number | null) => {
  if (expiresAt === null) {
    return 'No end date';
  }
  const days = Math.ceil((expiresAt - Date.now()) / DAY);
  if (days <= 0) {
    return 'Expired';
  }
  return days === 1 ? 'Ends within a day' : `Ends in ${days} days`;
};

const lastUse = (at: number | null) =>
  at === null ? 'Never used' : `Used ${Date.now() - at < DAY ? 'in the last day' : formatAge(at)}`;

/** A key, who it belongs to, and a way to revoke it. */
export function KeyRow({
  entry,
  viewer,
  organization,
}: {
  entry: Key;
  viewer: Viewer;
  organization: Membership;
}) {
  const change = useChange();
  const own = entry.owner?.id === viewer.id;
  const holder = own ? 'You' : (entry.owner?.name ?? organization.name);
  const id = encodeURIComponent(entry.id);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-4 border-b py-3.5 last:border-b-0 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)_2rem]">
      <div className="min-w-0">
        <p className="truncate font-medium">
          {entry.name}
          {entry.hint === '' ? null : (
            <span className="ml-2.5 font-mono text-xs font-normal text-muted-foreground">
              …{entry.hint}
            </span>
          )}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          {entry.role === 'writer' ? 'Reads and writes' : 'Only reads'}
          {entry.cleanup ? ', and runs cleanup' : null}
          <span className="md:hidden">, {holder}</span>
        </p>
      </div>
      <p className="truncate text-sm max-md:hidden">{holder}</p>
      <div className="min-w-0 text-sm max-md:hidden">
        <p className="truncate">{lifetime(entry.expiresAt)}</p>
        <p className="truncate text-muted-foreground">{lastUse(entry.lastUsedAt)}</p>
      </div>
      <Confirm
        trigger={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Revoke ${entry.name}, ${holder}`}
            className="text-muted-foreground hover:text-foreground"
          >
            <X />
          </Button>
        }
        title={`Revoke ${entry.name}?`}
        description={
          entry.cleanup
            ? 'Every machine that still uses it loses the cache right away, and it stops running cleanup. Then delete it from the server’s settings.'
            : 'Every machine that uses it loses the cache right away. This can’t be undone.'
        }
        confirm="Revoke key"
        consequence={`Revokes ${entry.name}, a key of ${organization.name}`}
        onConfirm={() => {
          change.mutate({
            method: 'DELETE',
            path: own ? `/api/keys/${id}` : `${organizationPath(organization.id)}/keys/${id}`,
            done: `${entry.name} revoked`,
          });
        }}
      />
    </li>
  );
}
