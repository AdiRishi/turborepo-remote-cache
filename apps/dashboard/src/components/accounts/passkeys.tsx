import { useSuspenseQuery } from '@tanstack/react-query';
import { KeyRound, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { passkeysQuery, useChange } from '@/lib/accounts';
import { usePasskeyCreation } from '@/lib/passkeys';

import type { Passkey } from '../../../contract';

import { Confirm } from './confirm';
import { PageTitle } from './page-title';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long' });

function PasskeyRow({ passkey }: { passkey: Passkey }) {
  const change = useChange();
  const name = passkey.name ?? 'Passkey';
  const added = dateFormat.format(passkey.addedAt);
  return (
    <li className="flex items-center gap-4 border-b py-3.5 last:border-b-0">
      <span className="grid size-9 place-items-center rounded-full bg-muted text-muted-foreground ring-1 ring-foreground/10">
        <KeyRound aria-hidden className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{name}</p>
        <p className="truncate text-sm text-muted-foreground">Added {added}</p>
      </div>
      <Confirm
        trigger={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${name}, added ${added}`}
            className="text-muted-foreground hover:text-foreground"
          >
            <X />
          </Button>
        }
        title="Remove this passkey?"
        description="It won't sign you in here any more. Delete it from your password manager too, which keeps its own copy."
        confirm="Remove passkey"
        consequence={`Removes ${name} from your account`}
        onConfirm={() => {
          change.mutate({
            method: 'DELETE',
            path: `/api/passkeys/${encodeURIComponent(passkey.id)}`,
            done: 'Passkey removed',
          });
        }}
      />
    </li>
  );
}

/** The viewer's own passkeys. */
export function Passkeys() {
  const { data: passkeys } = useSuspenseQuery(passkeysQuery);
  const creation = usePasskeyCreation();
  return (
    <>
      <PageTitle
        count={passkeys.length}
        unit={passkeys.length === 1 ? 'passkey' : 'passkeys'}
        description="Each one signs you in wherever your password manager syncs it. Add one from another device too, so losing this one doesn't lock you out."
        action={{
          label: 'Add a passkey',
          onClick: () => {
            creation.mutate(undefined);
          },
        }}
      />
      <ul aria-label="Your passkeys" className="mt-12 border-t">
        {passkeys.map((passkey) => (
          <PasskeyRow key={passkey.id} passkey={passkey} />
        ))}
      </ul>
    </>
  );
}
