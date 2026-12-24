import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { Blank, Pick, Value } from '@/components/ui/sentence';
import { toast } from '@/components/ui/toast';
import { createKey, KEY_LIFETIMES, KEY_ROLE_OPTIONS } from '@/lib/accounts';
import { callbackWith, computerName } from '@/lib/turbo-login';

import type { KeyRole, Viewer } from '../../../contract';

import { KEY_DAYS } from '../../../contract';
import { Door } from './door';
import { DoorButton } from './door-buttons';

/** What a link shows when it doesn't lead back to `turbo` on this computer. */
export function NotFromTurbo() {
  return (
    <Door
      long
      title="This link isn't from turbo"
      advice="Run turbo login on the computer you want to connect, and use the page it opens. Nothing was shared."
    >
      <DoorButton render={<Link to="/" />}>Open the dashboard</DoorButton>
    </Door>
  );
}

/** Asks someone whether `turbo`, on their own computer, may have a key of theirs. */
export function ApproveTurbo({
  viewer,
  callback,
  state,
}: {
  viewer: Viewer;
  callback: URL;
  state: string | undefined;
}) {
  const [org, setOrg] = useState(viewer.organizations[0]?.id ?? '');
  const [wanted, setWanted] = useState<KeyRole>('writer');
  const [lasts, setLasts] = useState('30');
  const [name, setName] = useState(() => computerName(navigator.userAgent));
  const navigate = useNavigate();
  const organization = viewer.organizations.find(({ id }) => id === org);
  const role = organization?.role === 'reader' ? 'reader' : wanted;
  const approval = useMutation({
    mutationFn: () =>
      createKey(org, {
        shared: false,
        name: name.trim(),
        role,
        days: KEY_DAYS.find((days) => String(days) === lasts) ?? 30,
      }),
    // Replaced, so that going back in the browser doesn't lead to an address that holds a key.
    onSuccess: (key) => {
      window.location.replace(callbackWith(callback, key, state));
    },
    onError: (error) => {
      toast.error("That didn't work", { description: error.message });
    },
  });
  const leaving = approval.isPending || approval.isSuccess;
  return (
    <Door
      long
      leaving={leaving}
      title={
        <>
          Let turbo on this{' '}
          <Blank
            label="Name for this computer"
            value={name}
            placeholder="computer"
            onChange={setName}
          />{' '}
          use{' '}
          {viewer.organizations.length > 1 ? (
            <Pick
              label="Organization"
              value={org}
              options={viewer.organizations.map(({ id, name: label }) => ({ value: id, label }))}
              onChange={setOrg}
            />
          ) : (
            <Value>{organization?.name}</Value>
          )}{' '}
          as a{' '}
          {organization?.role === 'reader' ? (
            <Value>reader</Value>
          ) : (
            <Pick
              label="What turbo can do"
              value={role}
              options={KEY_ROLE_OPTIONS}
              onChange={setWanted}
            />
          )}{' '}
          for <Pick label="How long" value={lasts} options={KEY_LIFETIMES} onChange={setLasts} />
        </>
      }
      advice="Allow this only if you just ran turbo login. It gets a key of your own, which you can revoke on the Keys page."
    >
      <DoorButton
        disabled={name.trim() === '' || leaving}
        data-agent-confirm={`Gives turbo on this computer a key to ${organization?.name ?? 'the cache'}`}
        onClick={() => {
          approval.mutate();
        }}
      >
        Allow
      </DoorButton>
      <DoorButton
        variant="outline"
        disabled={leaving}
        onClick={() => {
          void navigate({ to: '/' });
        }}
      >
        Cancel
      </DoorButton>
    </Door>
  );
}
