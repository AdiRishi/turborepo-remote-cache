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
} = {}) => {
  const onRangeChange = vi.fn<(range: StatsRange) => void>();
  const onTeamChange = vi.fn<(team: string | null) => void>();
  render(
    <Dashboard
      stats={weekOfStats(teams)}
      onRangeChange={onRangeChange}
      team={openTeam}
      onTeamChange={onTeamChange}
    />,
  );
  return { onRangeChange, onTeamChange };
};

test('an agent can name every control, pick a range and open a team', async () => {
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
  expect(await screen.findByText('saved on Wed, Oct 28, 2026')).toBeTruthy();
  expect(onTeamChange).toHaveBeenCalledWith('mobile');
});

test('pressing a team name asks to open that team', async () => {
  const { onTeamChange } = renderDashboard();

  await userEvent.click(screen.getByRole('button', { name: 'web' }));

  expect(onTeamChange).toHaveBeenCalledWith('web');
});

test('picking a day on the timeline shows that day, and Escape returns to the whole range', async () => {
  renderDashboard();
  const hero = screen.getByRole('region', { name: 'Time saved' });
  const taskSection = screen.getByRole('region', { name: 'Tasks' });
  const timeline = within(hero).getByRole('slider', { name: 'Time saved and spent per day' });
  expect(within(hero).getByText('1h 45m')).toBeTruthy();
  expect(within(taskSection).getByText('700 tasks')).toBeTruthy();

  act(() => {
    timeline.focus();
  });
  await userEvent.keyboard('{ArrowLeft}');

  expect(within(hero).getByText('saved on Mon, Nov 2, 2026')).toBeTruthy();
  expect(within(hero).getByText('15m 0s')).toBeTruthy();
  expect(within(taskSection).getByText('100 tasks')).toBeTruthy();
  expect(timeline.getAttribute('aria-valuetext')).toBe(
    'Mon, Nov 2, 2026: 25m 0s saved, 6m 40s spent running tasks',
  );

  await userEvent.keyboard('{Escape}');

  expect(within(hero).getByText('1h 45m')).toBeTruthy();
  expect(within(taskSection).getByText('700 tasks')).toBeTruthy();
});

test('agents are shown as a share of all runs', () => {
  renderDashboard();

  const clients = screen.getByRole('region', { name: 'Clients' });
  const claude = within(clients).getByText('Claude Code').closest('li');

  expect(claude?.textContent).toContain('20%');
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

test("Escape clears the day picked in a team's details before it closes them", async () => {
  const { onTeamChange } = renderDashboard({ openTeam: 'mobile' });
  const sheet = await screen.findByRole('dialog', { name: 'mobile' });
  act(() => {
    within(sheet).getByRole('slider', { name: 'Time saved by mobile per day' }).focus();
  });
  expect(within(sheet).getByText('saved on Tue, Nov 3, 2026')).toBeTruthy();

  await userEvent.keyboard('{Escape}');

  expect(within(sheet).queryByText('saved on Tue, Nov 3, 2026')).toBeNull();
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
