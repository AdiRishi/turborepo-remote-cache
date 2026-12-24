import type { ReactNode } from 'react';

import { usePreference } from '@ui-sdk/react/preferences';
import { BookOpen, Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatAge } from '@/lib/format';
import { COLOR_SCHEMES, colorScheme, isColorScheme } from '@/lib/theme';

import { BrandMark, Lockup } from './brand';

const DOCS_URL = 'https://turborepo-remote-cache.dev';

/** A dot that pings once each time fresh stats arrive. */
export function LiveDot({ updatedAt }: { updatedAt: number }) {
  return (
    <Tooltip type="label" toggleable>
      <TooltipTrigger className="relative flex size-7 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
        <span
          key={updatedAt}
          className="absolute size-2 rounded-full bg-remote motion-safe:animate-ping-once"
          aria-hidden
        />
        <span className="size-2 rounded-full bg-remote" aria-hidden />
      </TooltipTrigger>
      <TooltipContent>Updated {formatAge(updatedAt)}</TooltipContent>
    </Tooltip>
  );
}

function ThemeMenu() {
  const { value, resolved } = usePreference(colorScheme);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" />}
        aria-label="Color scheme"
      >
        {resolved === 'dark' ? <Moon /> : <Sun />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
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
            <DropdownMenuRadioItem key={scheme.value} value={scheme.value}>
              {scheme.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SiteHeader({ updatedAt, actions }: { updatedAt?: number; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 sm:px-8">
        <a href="/" className="flex items-center gap-3 text-foreground">
          <Lockup className="hidden h-[18px] w-auto sm:block" />
          <BrandMark className="size-5 sm:hidden" />
        </a>
        <div className="ml-auto flex items-center gap-1">
          {updatedAt === undefined ? null : <LiveDot updatedAt={updatedAt} />}
          {actions}
          <ThemeMenu />
          <Tooltip type="label">
            <TooltipTrigger
              render={<Button variant="ghost" size="icon-sm" render={<a href={DOCS_URL} />} />}
            >
              <BookOpen />
            </TooltipTrigger>
            <TooltipContent>Documentation</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
