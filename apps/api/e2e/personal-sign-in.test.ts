import { expect, test } from 'vitest';

import { openDevice } from '../tests/support/personal';

const origin = process.env.E2E_PERSONAL_URL;
const ticket = process.env.E2E_SETUP_CODE;
if (origin === undefined || ticket === undefined) {
  throw new Error(
    'Set E2E_PERSONAL_URL and E2E_SETUP_CODE. `pnpm test:e2e` starts a server for them.',
  );
}

const newDevice = () =>
  openDevice({ origin, transport: (path, init) => fetch(new URL(path, origin), init) });

test('the built server lets its owner in with a passkey, and then whoever they invite', async () => {
  const owner = newDevice();
  expect((await owner.createPasskey({ ticket, name: 'Adi' })).status).toBe(200);
  expect(await owner.viewer()).toMatchObject({ name: 'Adi', serverAdmin: true });
  expect((await newDevice().createPasskey({ ticket, name: 'Mallory' })).status).toBe(404);

  const invitations = '/api/organizations/default/invitations';
  const invited = await owner.write('POST', invitations, { name: 'Sam', role: 'writer' });
  const { link }: { link: string } = await invited.json();
  const sam = newDevice();
  const joining = { ticket: new URL(link).hash.slice(1), name: 'Sam' };
  expect((await sam.createPasskey(joining)).status).toBe(200);
  expect((await sam.write('POST', '/api/auth/sign-out')).status).toBe(204);
  expect((await sam.usePasskey()).status).toBe(200);
  expect(await sam.viewer()).toMatchObject({ name: 'Sam', organizations: [{ role: 'writer' }] });
});

test.each(['/join', '/passkeys'])('the server opens the dashboard at %s', async (path) => {
  const response = await fetch(new URL(path, origin));
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('<title>Turborepo Remote Cache</title>');
});
