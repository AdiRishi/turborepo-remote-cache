import { useState } from 'react';

import { Input } from '@/components/ui/input';
import { Value } from '@/components/ui/sentence';

import { Door } from './door';
import { DoorButton } from './door-buttons';

/** Asks whoever runs the server for its setup code. */
export function SetupCode({ host, onSubmit }: { host: string; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <Door
      long
      title={
        <>
          Set up <Value>{host}</Value>
        </>
      }
      advice="Enter the SETUP_CODE from this server's settings. It works once, and makes you a server admin."
    >
      <form
        className="flex w-full flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(code.trim());
        }}
      >
        <Input
          type="password"
          aria-label="Setup code"
          autoComplete="off"
          value={code}
          onValueChange={setCode}
          className="h-12 min-w-56 flex-1 rounded-xl bg-background px-4"
        />
        <DoorButton type="submit" disabled={code.trim() === ''}>
          Continue
        </DoorButton>
      </form>
    </Door>
  );
}
