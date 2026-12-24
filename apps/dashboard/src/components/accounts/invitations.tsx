import { useSuspenseQuery } from '@tanstack/react-query';

import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { articleFor, invitationsQuery, organizationPath, useChange } from '@/lib/accounts';

import type { Membership } from '../../../contract';

const DAY = 86_400_000;

const timeLeft = (expiresAt: number) => {
  const days = Math.ceil((expiresAt - Date.now()) / DAY);
  return days <= 1 ? 'Expires within a day' : `Expires in ${days} days`;
};

/** The links nobody has used yet. */
export function Invitations({ organization }: { organization: Membership }) {
  const { data: invitations } = useSuspenseQuery(invitationsQuery(organization.id));
  const change = useChange();
  if (invitations.length === 0) {
    return null;
  }
  return (
    <div className="mt-20">
      <Section title="Invitations">
        <ul className="border-t" aria-label="Invitations">
          {invitations.map(({ id, name, role, expiresAt }) => (
            <li key={id} className="flex items-center gap-4 border-b py-3.5 last:border-b-0">
              <p className="min-w-0 flex-1 truncate">
                <span className="font-medium">{name}</span>
                <span className="ml-3 text-sm text-muted-foreground">
                  Invited as {articleFor(role)} {role}
                </span>
              </p>
              <p className="text-sm text-muted-foreground max-sm:hidden">{timeLeft(expiresAt)}</p>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Cancel the invitation for ${name}`}
                data-agent-confirm={`Stops the invitation for ${name} from working`}
                className="-mr-2.5 text-muted-foreground"
                onClick={() => {
                  change.mutate({
                    method: 'DELETE',
                    path: `${organizationPath(organization.id)}/invitations/${encodeURIComponent(id)}`,
                    done: `Invitation for ${name} cancelled`,
                  });
                }}
              >
                Cancel
              </Button>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
