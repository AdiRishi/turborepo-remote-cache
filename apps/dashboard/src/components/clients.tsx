import { formatCount, formatPercent } from '@/lib/format';

import type { Share, Stats } from '../../contract';

import { Section } from './section';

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

function ShareList({
  title,
  shares,
  total,
  label,
}: {
  title: string;
  shares: readonly Share[];
  total: number;
  label: (name: string) => string;
}) {
  return (
    <div>
      <h3 className="text-sm text-muted-foreground">{title}</h3>
      <ul className="mt-3 space-y-3 text-sm tabular-nums">
        {topShares(shares).map(({ name, count }) => (
          <li key={name}>
            <div className="flex justify-between gap-4">
              <span className="truncate">{GROUPS.get(name) ?? label(name)}</span>
              <span className="text-muted-foreground">
                {formatPercent(count / total)}
                <span className="sr-only">, {formatCount(count)}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1 rounded-full bg-grid" aria-hidden>
              <div
                className="h-full min-w-1 rounded-full bg-foreground/60"
                style={{ width: `${(count / total) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const sum = (shares: readonly Share[]) => shares.reduce((total, { count }) => total + count, 0);

const itself = (name: string) => name;

export function Clients({ stats }: { stats: Stats }) {
  const { ci, agents, versions, platforms } = stats.clients;
  const breakdowns = [
    {
      title: 'Runs by CI',
      shares: ci,
      total: sum(ci),
      label: (name: string) => CI_NAMES[name] ?? titleCase(name),
    },
    {
      // Most runs have no agent, so agents are measured against every run rather than each other.
      title: 'Runs by agents',
      shares: agents,
      total: stats.totals.current.runs,
      label: (name: string) => AGENT_NAMES[name] ?? name,
    },
    { title: 'Requests by turbo version', shares: versions, total: sum(versions), label: itself },
    { title: 'Requests by platform', shares: platforms, total: sum(platforms), label: itself },
  ].filter(({ shares }) => sum(shares) > 0);
  if (breakdowns.length === 0) {
    return null;
  }
  return (
    <Section title="Clients">
      <div className="grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {breakdowns.map((breakdown) => (
          <ShareList key={breakdown.title} {...breakdown} />
        ))}
      </div>
    </Section>
  );
}
