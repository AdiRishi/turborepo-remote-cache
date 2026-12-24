import { useNavigate } from '@tanstack/react-router';
import { ChevronsUpDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import type { Membership, Viewer } from '../../../contract';

/** Switches between the organizations a person belongs to. */
export function OrganizationMenu({
  viewer,
  organization,
}: {
  viewer: Viewer;
  organization: Membership | undefined;
}) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Organization: ${organization?.name ?? 'none'}`}
        render={
          <Button
            variant="ghost"
            className="gap-1.5 px-2 text-sm font-semibold tracking-[-0.01em]"
          />
        }
      >
        <span className="max-w-40 truncate">{organization?.name ?? 'No organization'}</span>
        <ChevronsUpDown className="size-3.5! text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64 rounded-xl p-1.5" sideOffset={8}>
        <DropdownMenuRadioGroup
          value={organization?.id ?? ''}
          onValueChange={(org) => {
            const next = viewer.organizations.find(({ id }) => id === org);
            if (next) {
              // The page may be one that this person can't open in the other organization.
              void navigate(
                next.role === 'admin' ? { to: '.', search: { org } } : { to: '/', search: { org } },
              );
            }
          }}
        >
          <DropdownMenuLabel>Organizations</DropdownMenuLabel>
          {viewer.organizations.map(({ id, name, role }) => (
            <DropdownMenuRadioItem key={id} value={id} className="rounded-lg py-1.5 pl-2">
              <span className="truncate font-medium">{name}</span>
              <span className="ml-auto text-xs text-muted-foreground">{role}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {viewer.serverAdmin ? (
          <>
            <DropdownMenuSeparator className="-mx-1.5 my-1.5" />
            <DropdownMenuItem
              className="rounded-lg py-1.5 pl-2"
              onClick={() => {
                void navigate({ to: '/server', search: { org: organization?.id } });
              }}
            >
              Manage this server
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
