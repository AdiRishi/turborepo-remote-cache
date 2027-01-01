import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { Invitation, Session, SignInMethods, Viewer } from '../contract';

import { LINK, OVERVIEW, startAccountsServer } from './support/accounts-server';
import { openPage } from './support/open-page';

// jsdom has no passkeys, so this stands in for the browser's own prompt.
vi.mock('@simplewebauthn/browser', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@simplewebauthn/browser')>()),
  startAuthentication: () => Promise.resolve({ id: 'known-passkey' }),
}));

const ADI: Viewer = {
  id: 'adi',
  name: 'Adi',
  account: 'Passkey',
  passkeys: true,
  serverAdmin: true,
  organizations: [{ id: 'default', name: 'Home', role: 'admin' }],
};

const METHODS = {
  kind: 'personal',
  github: true,
  passkeys: true,
  setup: false,
} as const satisfies SignInMethods;

const as = (
  viewer: Viewer | null,
  methods: Partial<Extract<SignInMethods, { kind: 'personal' }>> = {},
): Session => ({
  accounts: true,
  signIn: { ...METHODS, ...methods },
  viewer,
});

const FOR_SAM: Invitation = {
  kind: 'invitation',
  name: 'Sam',
  role: 'writer',
  organization: 'Home',
  invitedBy: 'Adi',
};
const tickets = { 'for-sam': FOR_SAM, 'the-setup-code': { kind: 'setup' } } as const;

const agent = createAgent();

const headline = async () => (await screen.findByRole('heading', { level: 1 })).textContent;

beforeEach(() => {
  window.scrollTo = () => undefined;
});

describe('signing in', () => {
  test('offers what the server has turned on', async () => {
    startAccountsServer(as(null));
    openPage('/people');

    expect(await screen.findByRole('button', { name: 'Use a passkey' })).toBeTruthy();
    const github = screen.getByRole('button', { name: 'Continue with GitHub' }).closest('form');
    expect([github?.method, github?.getAttribute('action')]).toEqual(['post', '/api/auth/github']);
    expect(screen.queryByRole('link', { name: 'Use your setup code' })).toBeNull();
  });

  test('tells a stranger from GitHub to ask for a link', async () => {
    startAccountsServer(as(null, { passkeys: false }));
    openPage('/sign-in?error=not_invited&error_description=%40stranger');

    expect(await headline()).toBe("@strangerhasn't been invited");
    expect(screen.getByText(/invitation link\. Open it, then use GitHub\.$/u)).toBeTruthy();
  });

  test('tells someone whose passkey is blocked, and does not blame the passkey', async () => {
    startAccountsServer(as(null), { passkeyRefusal: { code: 'blocked', message: 'Passkey' } });
    openPage('/sign-in');

    await userEvent.click(await screen.findByRole('button', { name: 'Use a passkey' }));
    expect(await screen.findByText(/An admin of this server blocked this account/u)).toBeTruthy();
    expect(await headline()).toBe('This passkeyis blocked');
  });
});

describe('joining', () => {
  test('a link says who invited you and where, and takes its ticket to GitHub', async () => {
    startAccountsServer(as(null), { tickets });
    openPage('/join#for-sam');

    expect(await screen.findByText(/Adi invited you as a writer/u)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Your name').value).toBe('Sam');
    const github = screen.getByRole('button', { name: 'Continue with GitHub' }).closest('form');
    expect(github?.querySelector<HTMLInputElement>('[name=ticket]')?.value).toBe('for-sam');
  });

  test('a link that was used says so', async () => {
    startAccountsServer(as(null), { tickets });
    openPage('/join#used');

    expect(await headline()).toBe("This link doesn't work any more");
  });

  test('text that could never be a code leads back to the field', async () => {
    startAccountsServer(as(null, { setup: true }), { ticketStatus: 400 });
    openPage('/join');

    await userEvent.type(await screen.findByLabelText('Setup code'), 'pasted by mistake{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(screen.getByLabelText('Setup code')).toBeTruthy();
  });

  test('the owner types the setup code, and can correct it', async () => {
    startAccountsServer(as(null, { setup: true }), { tickets });
    openPage('/sign-in');

    await userEvent.click(await screen.findByRole('link', { name: 'Use your setup code' }));
    await userEvent.type(await screen.findByLabelText('Setup code'), 'a-typo{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await userEvent.type(screen.getByLabelText('Setup code'), 'the-setup-code{Enter}');

    expect(await screen.findByText(/You will be a server admin/u)).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Create a passkey' }).disabled,
    ).toBe(true);
  });

  test('a code the server could not check can be tried again', async () => {
    startAccountsServer(as(null, { setup: true }), { tickets, ticketStatus: 503 });
    openPage('/join');
    await userEvent.type(await screen.findByLabelText('Setup code'), 'the-setup-code{Enter}');
    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(await headline()).toBe("The server didn't answer");
    startAccountsServer(as(null, { setup: true }), { tickets });
    await userEvent.click(again);

    expect(await screen.findByText(/You will be a server admin/u)).toBeTruthy();
  });

  test('someone who is signed in joins with one press', async () => {
    const changes = startAccountsServer(as(ADI), { tickets });
    openPage('/join#for-sam');

    await userEvent.click(await screen.findByRole('button', { name: 'Join Home' }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
    });
    expect(changes).toEqual([
      { method: 'POST', path: '/api/auth/join', body: { ticket: 'for-sam' } },
    ]);
  });
});

describe('inviting', () => {
  test('makes a link to send, and lists the ones still open', async () => {
    const changes = startAccountsServer(as(ADI));
    openPage('/people');

    await userEvent.click(await screen.findByRole('button', { name: 'Invite someone' }));
    await userEvent.type(screen.getByLabelText('Their name'), 'Sam');
    await userEvent.click(screen.getByRole('button', { name: 'Create a link' }));
    expect((await screen.findByLabelText<HTMLInputElement>('The link')).value).toBe(LINK);
    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel the invitation for Inés Duarte' }),
    );

    await waitFor(() => {
      expect(changes).toEqual([
        {
          method: 'POST',
          path: '/api/organizations/default/invitations',
          body: { name: 'Sam', role: 'reader' },
        },
        {
          method: 'DELETE',
          path: '/api/organizations/default/invitations/ines',
          body: undefined,
        },
      ]);
    });
  });

  test('keeps the link from a browser agent, which cannot make one either', async () => {
    const changes = startAccountsServer(as(ADI));
    openPage('/people');
    const steps = [
      { ref: 'Invite someone', action: 'press' },
      { ref: 'Their name', action: 'setValue', args: ['Mallory'] },
      { ref: 'Create a link', action: 'press' },
    ];
    await screen.findByRole('button', { name: 'Invite someone' });
    expect((await agent.act({ steps })).ok).toBe(false);
    expect(changes).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Create a link' }));
    await screen.findByLabelText('The link');
    expect(JSON.stringify(agent.snapshot())).not.toContain('secret-ticket');
  });
});

test('an owner who set the server up again blocks the account they lost', async () => {
  const lost = { ...ADI, id: 'lost', name: 'Adi on the lost phone' };
  const people = [ADI, lost].map(({ id, name, account }) => ({
    id,
    name,
    account,
    organizations: ['Home'],
    serverAdmin: true,
    blocked: false,
  }));
  const signIn = { kind: 'personal', github: true, passkeys: true } as const;
  const changes = startAccountsServer(as(ADI), { overview: { ...OVERVIEW, people, signIn } });
  openPage('/server');

  await userEvent.click(await screen.findByRole('button', { name: `Block ${lost.name}` }));
  await userEvent.click(await screen.findByRole('button', { name: 'Block now' }));
  await waitFor(() => {
    expect(changes).toEqual([
      { method: 'PATCH', path: '/api/server/people/lost', body: { blocked: true } },
    ]);
  });
  expect(screen.queryByRole('button', { name: 'Block Adi' })).toBeNull();
});

test('someone removes one of their passkeys, and their password manager hears about it', async () => {
  const forgotten: unknown[] = [];
  vi.stubGlobal('PublicKeyCredential', {
    signalUnknownCredential: (credential: unknown) => {
      forgotten.push(credential);
      return Promise.resolve();
    },
  });
  const changes = startAccountsServer(as(ADI));
  openPage('/');

  await userEvent.click(await screen.findByRole('button', { name: 'Your account' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Your passkeys' }));
  await userEvent.click(await screen.findByRole('button', { name: /Remove iCloud Keychain/u }));
  await userEvent.click(await screen.findByRole('button', { name: 'Remove passkey' }));

  await waitFor(() => {
    expect(forgotten).toEqual([{ rpId: 'localhost', credentialId: 'cGhvbmU' }]);
  });
  expect(changes).toEqual([{ method: 'DELETE', path: '/api/passkeys/phone', body: undefined }]);
});
