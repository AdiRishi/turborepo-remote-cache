import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { expect, test, vi } from 'vitest';

import type { StatsRange } from '../contract';

import { Dashboard } from '../src/components/dashboard';
import { team, weekOfStats } from './fixtures';

const agent = createAgent();
const SUMMARY_ENTRIES = new Set(['more', 'closed']);

const renderDashboard = ({
  teams = [team('web', 3), team('mobile', 2)],
  openTeam = null as string | null,
  stats = weekOfStats(teams),
} = {}) => {
  const onRangeChange = vi.fn<(range: StatsRange) => void>();
  const onTeamChange = vi.fn<(team: string | null) => void>();
  render(
    <Dashboard
      stats={stats}
      onRangeChange={onRangeChange}
      team={openTeam}
      onTeamChange={onTeamChange}
    />,
  );
  return { onRangeChange, onTeamChange };
};

test('an agent can name every control, pick a range and a day, and open a team', async () => {
  const { onRangeChange, onTeamChange } = renderDashboard();

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage)
    .filter((entry) => !SUMMARY_ENTRIES.has(entry.component));
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
  }
  const labels = components.map((entry) => entry.label);
  for (const label of [
    'Time range',
    'Time saved and spent per day',
    'Team',
    'Hit rate',
    'web',
    'mobile',
    'web hit rate',
    'Storage per day',
  ]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label);
  }

  const result = await agent.act({
    steps: [
      { ref: 'Time range', action: 'setValue', args: ['90d'] },
      { ref: 'Time saved and spent per day', action: 'setValue', args: [0] },
      { ref: 'mobile', action: 'press' },
    ],
  });
  expect(result).toMatchObject({ ok: true });
  expect(onRangeChange).toHaveBeenCalledWith('90d');
  expect(await screen.findByText('of task time saved on Wed, Oct 28, 2026')).toBeTruthy();
  expect(onTeamChange).toHaveBeenCalledWith('mobile');
});

const listItem = (region: HTMLElement, name: string) => {
  const item = within(region)
    .getAllByRole('listitem')
    .find((candidate) => within(candidate).queryByText(name));
  if (!item) {
    throw new Error(`No list item shows ${name}`);
  }
  return item;
};

const focusSlider = (region: HTMLElement, name: string) => {
  act(() => {
    within(region).getByRole('slider', { name }).focus();
  });
};

test('picking a day on the timeline shows the figures and tasks of that day', async () => {
  renderDashboard();
  const hero = screen.getByRole('region', { name: 'Time saved' });
  expect(within(hero).getByText('8h 20m')).toBeTruthy();
  expect(screen.getByText('2,000 tasks')).toBeTruthy();

  focusSlider(hero, 'Time saved and spent per day');
  await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');

  expect(within(hero).getByText('of task time saved on Sun, Nov 1, 2026')).toBeTruthy();
  expect(within(hero).getByText('1h 40m')).toBeTruthy();
  expect(screen.getByText('400 tasks')).toBeTruthy();
  expect(within(hero).getByRole('slider').getAttribute('aria-valuetext')).toBe(
    'Sun, Nov 1, 2026: 1h 40m saved, 26m 40s spent running tasks',
  );
});

test.each([
  ['Escape', '{Escape}'],
  ['moving on to the next control', '{Tab}'],
])('%s returns from a picked day to the whole range', async (_, keys) => {
  renderDashboard();
  const hero = screen.getByRole('region', { name: 'Time saved' });
  focusSlider(hero, 'Time saved and spent per day');
  expect(within(hero).getByText('of task time saved on Tue, Nov 3, 2026')).toBeTruthy();

  await userEvent.keyboard(keys);

  expect(within(hero).getByText('8h 20m')).toBeTruthy();
  expect(screen.getByText('2,000 tasks')).toBeTruthy();
});

test('a picked day is not compared with the previous period', () => {
  renderDashboard();
  const hero = screen.getByRole('region', { name: 'Time saved' });
  const changes = () => within(hero).queryAllByText(/^(?:up|down|unchanged),$/u);
  expect(changes()).not.toHaveLength(0);

  focusSlider(hero, 'Time saved and spent per day');

  expect(changes()).toHaveLength(0);
});

test('the selected day shows bytes downloaded from and uploaded to the remote cache', async () => {
  renderDashboard();
  const hero = screen.getByRole('region', { name: 'Time saved' });
  const tasks = screen.getByRole('region', { name: 'Tasks' });

  focusSlider(hero, 'Time saved and spent per day');
  await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');

  expect(listItem(tasks, 'downloaded').textContent).toContain('280 MB');
  expect(listItem(tasks, 'uploaded').textContent).toContain('200 MB');
});

test('task changes compare rates, so a busier week that ran a smaller share of its tasks went down', () => {
  renderDashboard();
  const taskSection = screen.getByRole('region', { name: 'Tasks' });

  // 500 tasks ran, up from 400, but that is 25% of the week's tasks, down from 40%.
  const ran = listItem(taskSection, 'Tasks that ran').textContent;
  expect(ran).toContain('down, 15 pts');
  expect(ran).toContain('25% of all tasks');

  const remote = listItem(taskSection, 'Remote cache hits').textContent;
  expect(remote).toContain('up, 25 pts');
  expect(remote).toContain('58% of 1,200 lookups');
});

test('clients go by their product names, with agents as a share of all runs', () => {
  renderDashboard();
  const clients = screen.getByRole('region', { name: 'Clients' });

  expect(listItem(clients, 'GitHub Actions').textContent).toContain('60%');
  expect(listItem(clients, 'Not in CI').textContent).toContain('40%');
  expect(listItem(clients, 'Claude Code').textContent).toContain('20%');
});

test('picking a day in storage shows what was stored then, against the measurement before it', async () => {
  renderDashboard();
  const storage = screen.getByRole('region', { name: 'Storage' });
  expect(within(storage).getByText('4.2 GB')).toBeTruthy();
  expect(within(storage).getByText(/^900 artifacts, kept 30 days/u)).toBeTruthy();

  focusSlider(storage, 'Storage per day');
  expect(
    within(storage).getByText('900 artifacts on Tue, Nov 3, 2026. 1.1 GB less than Nov 2.'),
  ).toBeTruthy();

  await userEvent.keyboard('{ArrowLeft}');
  expect(within(storage).getByText('5.3 GB')).toBeTruthy();
  // Nothing was measured on Nov 1, so the change is from Oct 31.
  expect(
    within(storage).getByText('1,200 artifacts on Mon, Nov 2, 2026. 3.2 GB more than Oct 31.'),
  ).toBeTruthy();

  await userEvent.keyboard('{Escape}');
  expect(within(storage).getByText('4.2 GB')).toBeTruthy();
});

test('storage shows the estimate for now, then the measurement before it', async () => {
  const stats = weekOfStats([team('web', 3)]);
  stats.storage.estimate = {
    takenAt: stats.generatedAt,
    artifacts: 1100,
    bytes: 5_000_000_000,
  };
  renderDashboard({ stats });
  const storage = screen.getByRole('region', { name: 'Storage' });
  expect(within(storage).getByText('5 GB')).toBeTruthy();
  expect(
    within(storage).getByText('About 1,100 artifacts, kept 30 days. Last measured 1 hour ago.'),
  ).toBeTruthy();

  focusSlider(storage, 'Storage per day');
  expect(
    within(storage).getByText('About 1,100 artifacts now. 800 MB more than Nov 3.'),
  ).toBeTruthy();

  await userEvent.keyboard('{ArrowLeft}');
  expect(within(storage).getByText('4.2 GB')).toBeTruthy();
});

test('the open team shows its activity and closes back to no team', async () => {
  const { onTeamChange } = renderDashboard({ openTeam: 'mobile' });

  const sheet = await screen.findByRole('dialog', { name: 'mobile' });
  expect(within(sheet).getByText('Last 7 days')).toBeTruthy();
  expect(within(sheet).getByText('75%')).toBeTruthy();
  expect(within(sheet).getByText('12 in CI, 4 by agents')).toBeTruthy();

  await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));

  expect(onTeamChange).toHaveBeenCalledWith(null);
});

test("picking a day in a team's details shows what the team saved on it", async () => {
  renderDashboard({ openTeam: 'mobile' });
  const sheet = await screen.findByRole('dialog', { name: 'mobile' });
  expect(within(sheet).getByText('50m 0s')).toBeTruthy();

  focusSlider(sheet, 'Time saved by mobile per day');

  expect(within(sheet).getByText('of task time saved on Tue, Nov 3, 2026')).toBeTruthy();
  expect(within(sheet).getByText('5m 0s')).toBeTruthy();
});

test("Escape clears the day picked in a team's details before it closes them", async () => {
  const { onTeamChange } = renderDashboard({ openTeam: 'mobile' });
  const sheet = await screen.findByRole('dialog', { name: 'mobile' });
  focusSlider(sheet, 'Time saved by mobile per day');

  await userEvent.keyboard('{Escape}');

  expect(within(sheet).getByText('50m 0s')).toBeTruthy();
  expect(onTeamChange).not.toHaveBeenCalled();

  await userEvent.keyboard('{Escape}');

  expect(onTeamChange).toHaveBeenCalledWith(null);
});

test('a team that is not in the range opens nothing', () => {
  renderDashboard({ openTeam: 'gone' });

  expect(screen.queryByRole('dialog')).toBeNull();
});

test('many teams split into pages of ten, and a filter starts again from its first page', async () => {
  const names = Array.from(
    { length: 22 },
    (_, index) => `team-${String(index + 1).padStart(2, '0')}`,
  );
  renderDashboard({ teams: names.map((name, index) => team(name, 22 - index)) });
  const teams = screen.getByRole('region', { name: 'Teams' });
  const teamButtons = () =>
    within(teams)
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter((text) => text?.startsWith('team-'));

  expect(teamButtons()).toEqual(names.slice(0, 10));

  await userEvent.click(within(teams).getByRole('button', { name: 'Next teams' }));
  await userEvent.click(within(teams).getByRole('button', { name: 'Next teams' }));
  expect(teamButtons()).toEqual(['team-21', 'team-22']);

  const filter = within(teams).getByRole('searchbox', { name: 'Filter teams' });
  await userEvent.type(filter, '0');
  expect(teamButtons()).toEqual([...names.slice(0, 9), 'team-10']);

  await userEvent.type(filter, 'x');
  expect(teamButtons()).toEqual([]);
  expect(within(teams).getByText('No teams match “0x”.')).toBeTruthy();
});

test('a refresh down to ten teams drops the filter it had', async () => {
  const names = Array.from(
    { length: 11 },
    (_, index) => `team-${String(index + 1).padStart(2, '0')}`,
  );
  const view = (count: number) => (
    <Dashboard
      stats={weekOfStats(names.slice(0, count).map((name) => team(name, 1)))}
      onRangeChange={() => {}}
      team={null}
      onTeamChange={() => {}}
    />
  );
  const { rerender } = render(view(11));
  await userEvent.type(screen.getByRole('searchbox', { name: 'Filter teams' }), 'team-11');

  rerender(view(10));

  expect(screen.getAllByRole('button', { name: /^team-/u })).toHaveLength(10);
});

test('a few teams need no filter or pages', () => {
  renderDashboard();

  expect(screen.queryByRole('searchbox', { name: 'Filter teams' })).toBeNull();
  expect(screen.queryByRole('navigation', { name: 'Teams pages' })).toBeNull();
});
