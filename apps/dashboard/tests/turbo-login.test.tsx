import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { Session, Viewer } from '../contract';

import { callbackWith } from '../src/lib/turbo-login';
import { startAccountsServer } from './support/accounts-server';
import { openPage } from './support/open-page';

// jsdom has no passkeys, so this stands in for the browser's own prompt.
vi.mock('@simplewebauthn/browser', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@simplewebauthn/browser')>()),
  startAuthentication: () => Promise.resolve({ id: 'known-passkey' }),
}));

const MEI: Viewer = {
  id: 'mei',
  name: 'Mei Tanaka',
  account: 'mei@acme.com',
  passkeys: false,
  serverAdmin: false,
  organizations: [
    { id: 'default', name: 'Acme Web', role: 'reader' },
    { id: 'mobile', name: 'Acme Mobile', role: 'writer' },
  ],
};

const as = (viewer: Viewer | null): Session => ({
  accounts: true,
  signIn: { kind: 'company', provider: 'Okta', inviteOnly: false },
  viewer,
});

const pageFor = (redirect: string) =>
  `/turborepo/token?${new URLSearchParams({ redirect_uri: redirect, state: 'a+b/c=' }).toString()}`;

beforeEach(() => {
  window.scrollTo = () => undefined;
  // jsdom can't leave the page, and reports it when the key goes back to turbo.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('turbo login', () => {
  test('gets a key of the person who allows it, for the organization they pick', async () => {
    const changes = startAccountsServer(as(MEI));
    openPage(pageFor('http://127.0.0.1:9789'));

    // Mei only reads in the first organization, so there is nothing to choose there.
    await screen.findByRole('button', { name: 'Allow' });
    expect(screen.queryByRole('combobox', { name: 'What turbo can do' })).toBeNull();
    await userEvent.click(screen.getByRole('combobox', { name: 'Organization' }));
    await userEvent.click(await screen.findByRole('option', { name: /Acme Mobile/u }));
    expect(changes).toEqual([]);
    const name = screen.getByLabelText('Name for this computer');
    await userEvent.clear(name);
    await userEvent.type(name, 'laptop');
    await userEvent.click(screen.getByRole('button', { name: 'Allow' }));

    await waitFor(() => {
      expect(changes).toEqual([
        {
          method: 'POST',
          path: '/api/keys',
          body: { organization: 'mobile', name: 'laptop', role: 'writer', days: 30 },
        },
      ]);
    });
    // The key is on its way to turbo, so it is too late to say no.
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(true);
  });

  test.each([
    'https://evil.example',
    'http://evil.example:9789',
    'http://127.0.0.1.evil.example:9789',
    'http://127.0.0.1@evil.example',
    'https://127.0.0.1:9789',
    'javascript:alert(1)',
    '',
  ])('gives nothing to %s', async (redirect) => {
    const changes = startAccountsServer(as(MEI));
    openPage(pageFor(redirect));

    expect(await screen.findByText("This link isn't from turbo")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull();
    expect(changes).toEqual([]);
  });

  test('comes back to the same request after signing in', async () => {
    startAccountsServer(as(null));
    const page = pageFor('http://127.0.0.1:9789');
    openPage(page);

    const button = await screen.findByRole('button', { name: 'Continue with Okta' });
    const next = button.closest('form')?.querySelector<HTMLInputElement>('[name=next]')?.value;
    const asked = new URL(String(next), window.location.origin);
    expect(asked.pathname).toBe('/turborepo/token');
    expect(Object.fromEntries(asked.searchParams)).toEqual({
      redirect_uri: 'http://127.0.0.1:9789',
      state: 'a+b/c=',
    });
  });

  test('still knows the request after a passkey is refused', async () => {
    startAccountsServer(
      {
        accounts: true,
        signIn: { kind: 'personal', github: false, passkeys: true, setup: false },
        viewer: null,
      },
      { passkeyRefusal: { code: 'blocked', message: 'Passkey' } },
    );
    const page = pageFor('http://127.0.0.1:9789');
    openPage(page);

    await userEvent.click(await screen.findByRole('button', { name: 'Use a passkey' }));
    await screen.findByText(/An admin of this server blocked this account/u);
    expect(new URLSearchParams(window.location.search).get('next')).toBe(page);
  });

  test('hands back the state exactly as turbo sent it', () => {
    const address = callbackWith(new URL('http://127.0.0.1:9789'), 'trc_key', 'a+b/c=');
    const { origin, searchParams } = new URL(address);
    expect([origin, searchParams.get('token'), searchParams.get('state')]).toEqual([
      'http://127.0.0.1:9789',
      'trc_key',
      'a+b/c=',
    ]);
  });
});
