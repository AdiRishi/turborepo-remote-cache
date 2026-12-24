import { Link } from '@tanstack/react-router';
import { usePreference } from '@ui-sdk/react/preferences';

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
import { signOut } from '@/lib/accounts';
import { COLOR_SCHEMES, colorScheme, isColorScheme } from '@/lib/theme';

import type { Viewer } from '../../../contract';

import { Face } from './face';

export function AccountMenu({ viewer }: { viewer: Viewer }) {
  const { value } = usePreference(colorScheme);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Your account"
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Face name={viewer.name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5" sideOffset={8}>
        <div className="px-2 pt-1 pb-2">
          <p className="truncate font-medium">{viewer.name}</p>
          <p className="truncate text-xs text-muted-foreground">{viewer.account}</p>
        </div>
        <DropdownMenuSeparator className="-mx-1.5 my-1.5" />
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            if (isColorScheme(next)) {
              colorScheme.set(next);
            }
          }}
        >
          <DropdownMenuLabel>Color scheme</DropdownMenuLabel>
          {COLOR_SCHEMES.map((scheme) => (
            <DropdownMenuRadioItem
              key={scheme.value}
              value={scheme.value}
              className="rounded-lg pl-2"
            >
              {scheme.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator className="-mx-1.5 my-1.5" />
        {viewer.passkeys ? (
          <DropdownMenuItem className="rounded-lg pl-2" render={<Link to="/passkeys" />}>
            Your passkeys
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem className="rounded-lg pl-2" onClick={() => void signOut()}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
