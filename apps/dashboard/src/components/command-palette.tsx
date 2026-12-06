import type { LucideIcon } from 'lucide-react';

import { useShortcut, useShortcutHint } from '@ui-sdk/react/shortcuts';
import { BookOpen, Calendar, Monitor, Moon, PlugZap, Search, Sun, Users } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { RANGE_LABELS, RANGE_SHORTCUTS } from '@/lib/stats';
import { COLOR_SCHEMES, colorScheme } from '@/lib/theme';

import type { StatsRange } from '../../contract';

import { STATS_RANGES } from '../../contract';

interface Action {
  value: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
  run: () => void;
}

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

const LINKS = [
  {
    value: 'docs',
    label: 'Documentation',
    icon: BookOpen,
    href: 'https://turborepo-remote-cache.dev',
  },
  {
    value: 'connect',
    label: 'Connect turbo',
    icon: PlugZap,
    href: 'https://turborepo-remote-cache.dev/connect-turbo',
  },
] as const;

/** Searches every action on the page: ranges, teams, the colour scheme and the docs. Opens with Mod+K. */
export function CommandPalette({
  teams,
  onRangeChange,
  onTeamOpen,
}: {
  teams: readonly string[];
  onRangeChange: (range: StatsRange) => void;
  onTeamOpen: (team: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const hint = useShortcutHint('mod+k');

  const groups: { heading: string; actions: Action[] }[] = [
    {
      heading: 'Range',
      actions: STATS_RANGES.map((range) => ({
        value: `range:${range}`,
        label: RANGE_LABELS[range],
        icon: Calendar,
        shortcut: RANGE_SHORTCUTS[range],
        run: () => {
          onRangeChange(range);
        },
      })),
    },
    {
      heading: 'Teams',
      actions: teams.map((team) => ({
        value: `team:${team}`,
        label: team,
        icon: Users,
        run: () => {
          onTeamOpen(team);
        },
      })),
    },
    {
      heading: 'Color scheme',
      actions: COLOR_SCHEMES.map((scheme) => ({
        value: `scheme:${scheme.value}`,
        label: `${scheme.label} color scheme`,
        icon: THEME_ICONS[scheme.value],
        run: () => {
          colorScheme.set(scheme.value);
        },
      })),
    },
    {
      heading: 'Links',
      actions: LINKS.map((link) => ({
        value: link.value,
        label: link.label,
        icon: link.icon,
        run: () => {
          window.location.assign(link.href);
        },
      })),
    },
  ];
  const actions = new Map(
    groups.flatMap((group) => group.actions.map((action) => [action.value, action])),
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        shortcut="mod+k"
        render={<Button variant="outline" size="sm" />}
        className="mr-1 gap-2 text-muted-foreground"
      >
        <Search aria-hidden />
        <span className="max-sm:sr-only">Search</span>
        <Kbd className="max-sm:hidden" aria-hidden>
          {hint.text}
        </Kbd>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0 sm:max-w-lg"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <Command
          onAction={(value) => {
            actions.get(value)?.run();
            setOpen(false);
          }}
        >
          <CommandInput placeholder="Search ranges, teams and settings" />
          <CommandEmpty className="empty:py-0">Nothing matches.</CommandEmpty>
          <CommandList className="max-h-80">
            {groups
              .filter((group) => group.actions.length > 0)
              .map((group) => (
                <CommandGroup key={group.heading} heading={group.heading}>
                  {group.actions.map(({ value, label, icon: Icon, shortcut }) => (
                    <CommandItem key={value} value={value} label={label}>
                      <Icon aria-hidden />
                      {label}
                      {shortcut ? <CommandShortcut shortcut={shortcut} /> : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function RangeShortcut({
  range,
  onPick,
}: {
  range: StatsRange;
  onPick: (range: StatsRange) => void;
}) {
  useShortcut(
    RANGE_SHORTCUTS[range],
    () => {
      onPick(range);
    },
    { description: RANGE_LABELS[range] },
  );
  return null;
}

/** Picks a range with a number key, from 1 for the shortest. */
export function RangeShortcuts({ onPick }: { onPick: (range: StatsRange) => void }) {
  return STATS_RANGES.map((range) => <RangeShortcut key={range} range={range} onPick={onPick} />);
}
