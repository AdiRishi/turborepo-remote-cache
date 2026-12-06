import { cn } from 'cn';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCount, formatPercent } from '@/lib/format';

import type { Share, Stats } from '../../contract';

const SHOWN = 5;

// Rows that group several sources rather than naming one. The server reports requests without a
// `turbo` User-Agent as `unknown`.
const GROUPS = new Map([
  ['Other', 'Other'],
  ['unknown', 'Other clients'],
]);

// `turbo` reports CI providers by constant name. Title case covers the rest, such as `AZURE_PIPELINES`.
const CI_NAMES: Record<string, string> = {
  local: 'Not in CI',
  GITHUB_ACTIONS: 'GitHub Actions',
  GITLAB: 'GitLab CI',
  CIRCLE: 'CircleCI',
  CODEBUILD: 'AWS CodeBuild',
  TEAMCITY: 'TeamCity',
};

const AGENT_NAMES: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  cursor: 'Cursor',
  claude: 'Claude Code',
  'augment-cli': 'Augment',
  'cursor-cli': 'Cursor CLI',
  devin: 'Devin',
  replit: 'Replit',
  'github-copilot': 'GitHub Copilot',
  copilot: 'GitHub Copilot',
  gemini: 'Gemini CLI',
  opencode: 'opencode',
};

const titleCase = (name: string) =>
  name
    .toLowerCase()
    .split(/[_-]/u)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

/** Keeps the largest shares and folds the rest into one "Other" row. */
const topShares = (shares: readonly Share[]) => {
  if (shares.length <= SHOWN) {
    return shares;
  }
  const rest = shares.slice(SHOWN - 1).reduce((sum, { count }) => sum + count, 0);
  return [...shares.slice(0, SHOWN - 1), { name: 'Other', count: rest }];
};

/** Darker for larger shares, so the bar reads in order without a legend of hues. */
const shade = (rank: number) =>
  `color-mix(in oklab, var(--foreground) ${[78, 50, 32, 20, 12][rank] ?? 12}%, var(--background))`;

function ShareBar({
  shares,
  label,
  mono = false,
}: {
  shares: readonly Share[];
  label: (name: string) => string;
  /** Sets real names, such as versions and platforms, in the monospace face. */
  mono?: boolean;
}) {
  const total = shares.reduce((sum, { count }) => sum + count, 0);
  const shown = topShares(shares);
  return (
    <div>
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {shown.map(({ name, count }, rank) => (
          <div key={name} style={{ flexGrow: count, background: shade(rank) }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {shown.map(({ name, count }, rank) => (
          <li key={name} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: shade(rank) }} aria-hidden />
            <span className={cn(mono && !GROUPS.has(name) && 'font-mono')}>
              {GROUPS.get(name) ?? label(name)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {formatPercent(count / total)}
              <span className="sr-only">, {formatCount(count)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Clients({ stats }: { stats: Stats }) {
  const { ci, agents, versions, platforms } = stats.clients;
  const breakdowns = [
    {
      id: 'ci',
      title: 'CI',
      shares: ci,
      label: (name: string) => CI_NAMES[name] ?? titleCase(name),
    },
    {
      id: 'agents',
      title: 'Agents',
      shares: agents,
      label: (name: string) => AGENT_NAMES[name] ?? name,
    },
    { id: 'versions', title: 'turbo', shares: versions, label: (name: string) => name, mono: true },
    {
      id: 'platforms',
      title: 'Platforms',
      shares: platforms,
      label: (name: string) => name,
      mono: true,
    },
  ].filter(({ shares }) => shares.some(({ count }) => count > 0));
  const [first] = breakdowns;
  if (!first) {
    return null;
  }
  return (
    <section aria-labelledby="clients-heading">
      <h2 id="clients-heading" className="text-sm text-muted-foreground">
        Clients
      </h2>
      <Tabs defaultValue={first.id} className="mt-2 gap-4">
        <TabsList variant="line" aria-label="Clients" className="-ml-1.5">
          {breakdowns.map(({ id, title }) => (
            <TabsTrigger key={id} value={id}>
              {title}
            </TabsTrigger>
          ))}
        </TabsList>
        {breakdowns.map(({ id, shares, label, mono }) => (
          <TabsContent key={id} value={id}>
            <ShareBar shares={shares} label={label} mono={mono} />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
