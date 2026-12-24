import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { Role, Session } from '../contract';

import { startAccountsServer } from './support/accounts-server';
import { openPage } from './support/open-page';

const as = (role: Role): Session => ({
  accounts: true,
  signIn: { kind: 'company', provider: 'Okta', inviteOnly: false },
  viewer: {
    id: 'mei',
    name: 'Mei Tanaka',
    account: 'mei@acme.com',
    passkeys: false,
    serverAdmin: false,
    organizations: [
      { id: 'default', name: 'Acme Web', role },
      { id: 'mobile', name: 'Acme Mobile', role: 'reader' },
    ],
  },
});

const pick = async (label: string, option: RegExp | string) => {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
};

beforeEach(() => {
  window.scrollTo = () => undefined;
});

describe('keys', () => {
  test('a reader makes a key for themselves, which only reads', async () => {
    const changes = startAccountsServer(as('reader'));
    openPage('/keys');

    await userEvent.click(await screen.findByRole('button', { name: 'New key' }));
    await userEvent.type(screen.getByLabelText('Key name'), 'Desktop');
    expect(screen.queryByRole('combobox', { name: 'What the key can do' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Who the key belongs to' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));

    expect((await screen.findByLabelText<HTMLInputElement>('The key')).value).toBe(
      'trc_secret-key',
    );
    expect(changes).toEqual([
      {
        method: 'POST',
        path: '/api/keys',
        body: { organization: 'default', name: 'Desktop', role: 'reader', days: 90 },
      },
    ]);
  });

  test('an admin makes one for the organization that lasts until it is revoked', async () => {
    const changes = startAccountsServer(as('admin'));
    openPage('/keys');

    await userEvent.click(await screen.findByRole('button', { name: 'New key' }));
    await userEvent.type(screen.getByLabelText('Key name'), 'CI');
    await pick('Who the key belongs to', /Acme Web/u);
    await pick('How long the key lasts', 'until revoked');
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));

    await waitFor(() => {
      expect(changes).toEqual([
        {
          method: 'POST',
          path: '/api/organizations/default/keys',
          body: { name: 'CI', role: 'writer', days: null },
        },
      ]);
    });
  });

  test('a key that is on its way cannot be cancelled, because nothing would show it', async () => {
    startAccountsServer(as('reader'));
    openPage('/keys');
    await userEvent.click(await screen.findByRole('button', { name: 'New key' }));
    const answer = window.fetch;
    const arrival = Promise.withResolvers<undefined>();
    vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
      await arrival.promise;
      return answer(path, init);
    });

    await userEvent.type(screen.getByLabelText('Key name'), 'Desktop');
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    arrival.resolve(undefined);
    expect(await screen.findByLabelText('The key')).toBeTruthy();
  });

  test('an own key always ends, even after picking one for the organization', async () => {
    startAccountsServer(as('admin'));
    openPage('/keys');

    await userEvent.click(await screen.findByRole('button', { name: 'New key' }));
    await pick('Who the key belongs to', /Acme Web/u);
    await pick('How long the key lasts', 'until revoked');
    await pick('Who the key belongs to', /^me/u);
    const lasts = screen.getByRole('combobox', { name: 'How long the key lasts' });
    expect(lasts.textContent).toBe('90 days');
  });

  test('revoking asks first, and uses the path that fits whose key it is', async () => {
    const changes = startAccountsServer(as('admin'));
    openPage('/keys');

    for (const name of ['Revoke Laptop, You', 'Revoke GitHub Actions, Acme Web']) {
      await userEvent.click(await screen.findByRole('button', { name }));
      await userEvent.click(await screen.findByRole('button', { name: 'Revoke key' }));
    }
    await waitFor(() => {
      expect(changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
        'DELETE /api/keys/laptop',
        'DELETE /api/organizations/default/keys/ci',
      ]);
    });
  });

  test('a browser agent can neither make a key nor read one', async () => {
    const agent = createAgent();
    const changes = startAccountsServer(as('admin'));
    openPage('/keys');
    await screen.findByRole('button', { name: 'New key' });
    const steps = [
      { ref: 'New key', action: 'press' },
      { ref: 'Key name', action: 'setValue', args: ['Mine'] },
      { ref: 'Create key', action: 'press' },
    ];
    expect((await agent.act({ steps })).ok).toBe(false);
    expect(changes).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    await screen.findByLabelText('The key');
    expect(JSON.stringify(agent.snapshot())).not.toContain('trc_secret-key');
  });
});

describe('GitHub Actions', () => {
  test('an admin lets a repository in, from one branch or from every workflow', async () => {
    const changes = startAccountsServer(as('admin'));
    openPage('/keys');

    await userEvent.click(await screen.findByRole('button', { name: 'Allow a repository' }));
    await userEvent.type(screen.getByLabelText('Repository'), 'acme/api');
    await userEvent.click(screen.getByRole('button', { name: 'Allow it' }));
    await screen.findByText('acme/api can use this cache');

    await userEvent.click(screen.getByRole('button', { name: 'Allow a repository' }));
    await userEvent.type(await screen.findByLabelText('Repository'), 'acme/docs');
    await pick('What its workflows can do', /^read ?Downloads cached/iu);
    await pick('Which workflows', /every workflow/iu);
    expect(screen.queryByLabelText('Branch')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Allow it' }));
    await screen.findByText('acme/docs can use this cache');

    const path = '/api/organizations/default/ci-rules';
    expect(changes).toEqual([
      { method: 'POST', path, body: { repository: 'acme/api', role: 'writer', branch: 'main' } },
      { method: 'POST', path, body: { repository: 'acme/docs', role: 'reader', branch: null } },
    ]);
  });

  test('stopping a repository asks first', async () => {
    const changes = startAccountsServer(as('admin'));
    openPage('/keys');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Stop acme/web, Branch main' }),
    );
    expect(changes).toEqual([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Stop it' }));
    await waitFor(() => {
      expect(changes).toEqual([
        { method: 'DELETE', path: '/api/organizations/default/ci-rules/web', body: undefined },
      ]);
    });
  });

  test('is for admins', async () => {
    startAccountsServer(as('reader'));
    openPage('/keys');
    await screen.findByRole('button', { name: 'New key' });
    expect(screen.queryByText('GitHub Actions')).toBeNull();
  });
});

test('switching organization stays on the keys, which everyone has', async () => {
  startAccountsServer(as('reader'));
  openPage('/keys');

  await userEvent.click(await screen.findByRole('button', { name: 'Organization: Acme Web' }));
  await userEvent.click(screen.getByRole('menuitemradio', { name: /Acme Mobile/u }));
  expect(await screen.findByText(/You have no keys here yet/u)).toBeTruthy();
  expect(window.location.pathname + window.location.search).toBe('/keys?org=mobile');
});

test('usage shows the stats of the organization in the address', async () => {
  startAccountsServer(as('reader'));
  openPage('/?org=mobile&team=phone');

  const details = await screen.findByRole('dialog', { name: 'phone' });
  expect(details.textContent).toContain('Last 7 days');
});
