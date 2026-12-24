import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Pick } from '@/components/ui/sentence';
import { articleFor, organizationPath, ROLE_OPTIONS, useChange } from '@/lib/accounts';

import type { Membership, Person } from '../../../contract';

import { Confirm } from './confirm';
import { Face } from './face';

/** Someone in an organization, with their role and a way to remove them. */
export function PersonRow({
  person,
  organization,
  you,
}: {
  person: Person;
  organization: Membership;
  you: boolean;
}) {
  const change = useChange();
  const path = `${organizationPath(organization.id)}/people/${encodeURIComponent(person.id)}`;
  const fixed = you || person.serverAdmin;
  return (
    <li className="grid grid-cols-[auto_1fr_auto_2rem] items-center gap-x-4 border-b py-3.5 last:border-b-0 md:grid-cols-[auto_minmax(0,3fr)_minmax(0,2fr)_2rem]">
      <Face name={person.name} className="size-9 text-xs" />
      <div className="min-w-0">
        <p className="truncate font-medium">
          {person.name}
          {you ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          {person.name === person.email ? "Hasn't signed in yet" : person.email}
        </p>
      </div>
      <p
        className="text-sm"
        data-agent-confirm={`Changes what ${person.name} can do in ${organization.name}`}
      >
        {fixed ? (
          <span className="inline-block first-letter:uppercase">
            {person.serverAdmin ? 'Server admin' : person.role}
          </span>
        ) : (
          <Pick
            label={`Role for ${person.name}`}
            value={person.role}
            options={ROLE_OPTIONS}
            className="inline-block font-normal underline-offset-4 first-letter:uppercase"
            onChange={(role) => {
              change.mutate({
                method: 'PATCH',
                path,
                body: { role },
                done: `${person.name} is now ${articleFor(role)} ${role}`,
              });
            }}
          />
        )}
      </p>
      {fixed ? (
        <span />
      ) : (
        <Confirm
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${person.name}`}
              className="text-muted-foreground hover:text-foreground"
            >
              <X />
            </Button>
          }
          title={`Remove ${person.name}?`}
          description={`They lose access to ${organization.name} right away.`}
          confirm="Remove from organization"
          consequence={`Removes ${person.name} from ${organization.name}`}
          onConfirm={() => {
            change.mutate({ method: 'DELETE', path, done: `${person.name} removed` });
          }}
        />
      )}
    </li>
  );
}
