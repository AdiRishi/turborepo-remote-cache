import { cn } from 'cn';

import { Button } from '@/components/ui/button';
import { useChange } from '@/lib/accounts';

import type { ServerOverview } from '../../../contract';

import { Confirm } from './confirm';
import { Face } from './face';

/** Someone on the server, with a way to block them from all of it. */
export function ServerPersonRow({
  person,
  blockable,
}: {
  person: ServerOverview['people'][number];
  blockable: boolean;
}) {
  const change = useChange();
  const setBlocked = (blocked: boolean) => {
    change.mutate({
      method: 'PATCH',
      path: `/api/server/people/${encodeURIComponent(person.id)}`,
      body: { blocked },
      done: `${person.name} ${blocked ? 'blocked' : 'unblocked'}`,
    });
  };
  return (
    <li className="flex items-center gap-4 border-b py-3 last:border-b-0">
      <Face name={person.name} />
      <p className="min-w-0 flex-1 truncate">
        <span className={cn('font-medium', person.blocked && 'text-muted-foreground line-through')}>
          {person.name}
        </span>
        {person.name === person.account ? null : (
          <span className="ml-3 text-sm text-muted-foreground max-sm:hidden">{person.account}</span>
        )}
      </p>
      <p className="text-sm text-muted-foreground max-md:hidden">
        {person.organizations.join(', ')}
      </p>
      {person.serverAdmin ? <p className="text-sm text-muted-foreground">Server admin</p> : null}
      <div className="-mr-2.5 flex w-20 justify-end empty:hidden">
        {person.blocked ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Unblock ${person.name}`}
            data-agent-confirm={`Lets ${person.name} use the server again`}
            onClick={() => {
              setBlocked(false);
            }}
          >
            Unblock
          </Button>
        ) : blockable ? (
          <Confirm
            trigger={
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Block ${person.name}`}
                className="text-muted-foreground"
              >
                Block
              </Button>
            }
            title={`Block ${person.name}?`}
            description="They're signed out of this server right away, and can't sign in again until you unblock them."
            confirm="Block now"
            consequence={`Blocks ${person.name} from the whole server`}
            onConfirm={() => {
              setBlocked(true);
            }}
          />
        ) : null}
      </div>
    </li>
  );
}
