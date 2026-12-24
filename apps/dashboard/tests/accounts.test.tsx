import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import type { Session, Viewer } from '../contract';

import { startAccountsServer } from './support/accounts-server';
import { openPage } from './support/open-page';

const JANE: Viewer = {
  id: 'jane',
  name: 'Jane Okafor',
  account: 'jane@acme.com',
  passkeys: false,
  serverAdmin: true,
  organizations: [
    { id: 'default', name: 'Acme Web', role: 'admin' },
    { id: 'mobile', name: 'Acme Mobile', role: 'admin' },
  ],
};

const READER: Viewer = {
  id: 'mei',
  name: 'Mei Tanaka',
  account: 'mei@acme.com',
  passkeys: false,
  serverAdmin: false,
  organizations: [{ id: 'default', name: 'Acme Web', role: 'reader' }],
};

const as = (viewer: Viewer | null, inviteOnly = false): Session => ({
  accounts: true,
  signIn: { kind: 'company', provider: 'Okta', inviteOnly },
  viewer,
});

const agent = createAgent();
const SUMMARY_ENTRIES = new Set(['more', 'closed']);

beforeEach(() => {
  window.scrollTo = () => undefined;
});

describe('who sees what', () => {
  test('a server without accounts keeps its public dashboard, whatever the address', async () => {
    startAccountsServer({ accounts: false });
    openPage('/people');

    expect(await screen.findByRole('radiogroup', { name: 'Time range' })).toBeTruthy();
    expect(window.location.pathname).toBe('/');
    expect(screen.queryByRole('button', { name: 'Your account' })).toBeNull();
  });

  test.each(['/', '/people', '/activity', '/server'])(
    'someone who is not signed in goes from %s to the sign-in page',
    async (address) => {
      startAccountsServer(as(null));
      openPage(address);

      const button = await screen.findByRole('button', { name: 'Continue with Okta' });
      expect(window.location.pathname).toBe('/sign-in');
      // The browser posts the form itself, so that it can follow the redirect to the provider.
      const form = button.closest('form');
      expect([form?.method, form?.getAttribute('action')]).toEqual(['post', '/api/auth/sign-in']);
    },
  );

  test('a reader sees the dashboard, and none of the admin pages', async () => {
    startAccountsServer(as(READER));
    openPage('/people');

    expect(await screen.findByRole('radiogroup', { name: 'Time range' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'People' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Organization: Acme Web' }));
    expect(screen.queryByRole('menuitem', { name: 'Manage this server' })).toBeNull();
  });

  test('someone in no organization learns what to ask for', async () => {
    startAccountsServer(as({ ...READER, organizations: [] }));
    openPage('/');

    expect(await screen.findByText("You're not in an organization")).toBeTruthy();
    expect(screen.getByText('mei@acme.com', { selector: 'code' })).toBeTruthy();
  });

  test('switching organization opens the same page for the other one', async () => {
    startAccountsServer(as(JANE));
    openPage('/people');

    await userEvent.click(await screen.findByRole('button', { name: 'Organization: Acme Web' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Acme Mobile/u }));

    expect(await screen.findByText(/No one is in this organization yet/u)).toBeTruthy();
    expect(window.location.search).toBe('?org=mobile');
  });
});

test.each([
  ['domain_not_allowed', "can't sign in here"],
  ['not_invited', "hasn't been added yet"],
  ['email_not_verified', "isn't verified yet"],
  ['blocked', 'is blocked'],
])('a refused sign-in with %s names the address and the reason', async (error, reason) => {
  startAccountsServer(as(null));
  openPage(`/sign-in?error=${error}&error_description=sam%40gmail.com`);

  const heading = await screen.findByRole('heading', { level: 1 });
  expect(heading.textContent).toBe(`sam@gmail.com${reason}`);
});

test('an invite-only server says so before anyone tries to sign in', async () => {
  startAccountsServer(as(null, true));
  openPage('/sign-in');

  expect(await screen.findByText('Only people an admin has added can sign in.')).toBeTruthy();
});

describe('changes', () => {
  test('adding someone sends their address and role', async () => {
    const changes = startAccountsServer(as(JANE));
    openPage('/people');

    await userEvent.click(await screen.findByRole('button', { name: 'Add someone' }));
    const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Add to organization' });
    expect(submit.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Email address'), 'ingrid@acme.com');
    await userEvent.click(submit);

    expect(await screen.findByText('ingrid@acme.com added')).toBeTruthy();
    expect(changes).toEqual([
      {
        method: 'POST',
        path: '/api/organizations/default/people',
        body: { email: 'ingrid@acme.com', role: 'reader' },
      },
    ]);
  });

  test('a change the server refuses shows its reason, and keeps what was typed', async () => {
    startAccountsServer(as(JANE), { refusal: 'mei@acme.com is already in this organization' });
    openPage('/people');

    await userEvent.click(await screen.findByRole('button', { name: 'Add someone' }));
    await userEvent.type(screen.getByLabelText('Email address'), 'mei@acme.com{Enter}');

    expect(await screen.findByText('mei@acme.com is already in this organization')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Email address').value).toBe('mei@acme.com');
  });

  test('a role is changed in place, but not your own', async () => {
    const changes = startAccountsServer(as(JANE));
    openPage('/people');

    const list = await screen.findByRole('list', { name: 'People' });
    expect(within(list).queryByLabelText('Role for Jane Okafor')).toBeNull();
    await userEvent.click(within(list).getByLabelText('Role for Mei Tanaka'));
    await userEvent.click(screen.getByRole('option', { name: /writer/iu }));

    expect(await screen.findByText('Mei Tanaka is now a writer')).toBeTruthy();
    expect(changes).toEqual([
      { method: 'PATCH', path: '/api/organizations/default/people/mei', body: { role: 'writer' } },
    ]);
  });

  test('removing someone asks first, and Cancel changes nothing', async () => {
    const changes = startAccountsServer(as(JANE));
    openPage('/people');

    const remove = await screen.findByRole('button', { name: 'Remove Mei Tanaka' });
    await userEvent.click(remove);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(changes).toEqual([]);

    await userEvent.click(remove);
    await userEvent.click(screen.getByRole('button', { name: 'Remove from organization' }));
    await waitFor(() => {
      expect(changes).toEqual([
        { method: 'DELETE', path: '/api/organizations/default/people/mei', body: undefined },
      ]);
    });
  });

  test('a server admin renames an organization, and unblocks someone', async () => {
    const changes = startAccountsServer(as(JANE));
    openPage('/server');

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Acme Mobile' }));
    await userEvent.type(screen.getByLabelText('Organization name'), 'Acme Apps{Enter}');
    expect(await screen.findByText('Acme Mobile is now Acme Apps')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Unblock Sam Whitlock' }));

    await waitFor(() => {
      expect(changes).toEqual([
        { method: 'PATCH', path: '/api/organizations/mobile', body: { name: 'Acme Apps' } },
        { method: 'PATCH', path: '/api/server/people/sam', body: { blocked: false } },
      ]);
    });
  });
});

test('a sign-out that fails says so, and stays on the page', async () => {
  startAccountsServer(as(JANE), { refusal: 'The server is busy' });
  openPage('/people');

  await userEvent.click(await screen.findByRole('button', { name: 'Your account' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

  expect(await screen.findByText("You're still signed in")).toBeTruthy();
  expect(window.location.pathname).toBe('/people');
});

test('the log reads as sentences', async () => {
  startAccountsServer(as(JANE));
  openPage('/activity');

  const today = await screen.findByRole('list', { name: 'Changes, Today' });
  const sentences = within(today)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('[data-slot="timeline-title"]')?.textContent);
  expect(sentences).toEqual([
    'Jane Okafor made Sam Whitlock a writer',
    'Mei Tanaka signed in for the first time and joined as a reader',
    'Jane Okafor renamed Default to Acme Web',
  ]);
});

test('usage makes way for the sign-in page when the session ends while it is open', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  startAccountsServer(as(READER));
  openPage('/');
  await screen.findByRole('radiogroup', { name: 'Time range' });
  startAccountsServer(as(null), { stats: 401 });
  await vi.advanceTimersByTimeAsync(60_000);

  expect(await screen.findByRole('button', { name: 'Continue with Okta' })).toBeTruthy();
});

test('without accounts, a proxy that refuses the stats leaves them up with a notice', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  startAccountsServer({ accounts: false });
  openPage('/');
  await screen.findByRole('radiogroup', { name: 'Time range' });
  startAccountsServer({ accounts: false }, { stats: 401 });
  await vi.advanceTimersByTimeAsync(60_000);

  expect(await screen.findByText("The stats didn't refresh")).toBeTruthy();
  expect(screen.getByRole('radiogroup', { name: 'Time range' })).toBeTruthy();
});

describe('browser agents', () => {
  test.each([
    ['/people', 'Add someone'],
    ['/activity', 'Your account'],
    ['/server', 'New organization'],
  ])('can name every control on %s', async (address, control) => {
    startAccountsServer(as(JANE));
    openPage(address);
    await screen.findByRole('button', { name: control });

    const unnamed = agent
      .snapshot()
      .filter((entry) => !entry.offPage)
      .filter((entry) => !SUMMARY_ENTRIES.has(entry.component))
      .filter((entry) => !entry.label)
      .map((entry) => entry.component);
    expect(unnamed).toEqual([]);
  });

  test('cannot change who has access without a person', async () => {
    const changes = startAccountsServer(as(JANE));
    openPage('/people');
    await screen.findByRole('button', { name: 'Add someone' });

    const attempts = [
      [{ ref: 'Role for Mei Tanaka', action: 'setValue', args: ['admin'] }],
      [{ ref: 'Remove Mei Tanaka', action: 'press', args: ['Remove from organization'] }],
      [
        { ref: 'Add someone', action: 'press' },
        { ref: 'Email address', action: 'setValue', args: ['x@acme.com'] },
        { ref: 'Add to organization', action: 'press' },
      ],
    ];
    for (const steps of attempts) {
      expect((await agent.act({ steps })).ok).toBe(false);
    }
    openPage('/server');
    await screen.findByRole('button', { name: 'Unblock Sam Whitlock' });
    const unblock = { ref: 'Unblock Sam Whitlock', action: 'press' };
    expect((await agent.act({ steps: [unblock] })).ok).toBe(false);
    expect(changes).toEqual([]);
  });
});
