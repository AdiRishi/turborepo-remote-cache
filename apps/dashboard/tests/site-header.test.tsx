import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Preferences } from '@ui-sdk/react/preferences';
import { beforeEach, expect, test, vi } from 'vitest';

import type { StatsRange } from '../contract';

import { CommandPalette, RangeShortcuts } from '../src/components/command-palette';
import { SiteHeader } from '../src/components/site-header';
import { colorScheme } from '../src/lib/theme';

const renderHeader = () => {
  const onRangeChange = vi.fn<(range: StatsRange) => void>();
  const onTeamOpen = vi.fn<(team: string) => void>();
  render(
    <Preferences preferences={[colorScheme]}>
      <SiteHeader
        updatedAt={Date.now()}
        actions={
          <CommandPalette
            teams={['web', 'mobile']}
            onRangeChange={onRangeChange}
            onTeamOpen={onTeamOpen}
          />
        }
      />
      <RangeShortcuts onPick={onRangeChange} />
    </Preferences>,
  );
  return { onRangeChange, onTeamOpen };
};

beforeEach(() => {
  colorScheme.set('system');
  localStorage.clear();
});

test('Ctrl+K opens the palette, and picking a team opens it and closes the palette', async () => {
  const { onTeamOpen } = renderHeader();

  await userEvent.keyboard('{Control>}k{/Control}');
  const search = await screen.findByRole('combobox', { name: 'Search ranges, teams and settings' });
  await userEvent.type(search, 'mob{Enter}');

  expect(onTeamOpen).toHaveBeenCalledWith('mobile');
  expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
});

test('the palette picks a range', async () => {
  const { onRangeChange } = renderHeader();

  await userEvent.click(screen.getByRole('button', { name: /Search/u }));
  await userEvent.click(await screen.findByRole('option', { name: /Last 90 days/u }));

  expect(onRangeChange).toHaveBeenCalledWith('90d');
});

test('number keys pick a range, but not while typing in a field', async () => {
  const { onRangeChange } = renderHeader();

  await userEvent.keyboard('3');
  expect(onRangeChange).toHaveBeenLastCalledWith('30d');

  onRangeChange.mockClear();
  await userEvent.click(screen.getByRole('button', { name: /Search/u }));
  await userEvent.type(await screen.findByRole('combobox'), '1');
  expect(onRangeChange).not.toHaveBeenCalled();
});

test('the color scheme menu applies the scheme to the page and remembers it', async () => {
  renderHeader();

  await userEvent.click(screen.getByRole('button', { name: 'Color scheme' }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Dark' }));

  expect(document.documentElement.dataset.colorScheme).toBe('dark');
  expect(localStorage.getItem('theme')).toBe('dark');
});

test('the palette switches the color scheme too', async () => {
  renderHeader();

  await userEvent.click(screen.getByRole('button', { name: /Search/u }));
  await userEvent.click(await screen.findByRole('option', { name: /Light color scheme/u }));

  expect(document.documentElement.dataset.colorScheme).toBe('light');
  expect(localStorage.getItem('theme')).toBe('light');
});
