import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Blank, Pick, Sentence, Value } from '@/components/ui/sentence';
import { toast } from '@/components/ui/toast';
import { articleFor, createInvitation, ROLE_OPTIONS, useReloadAccounts } from '@/lib/accounts';

import type { Membership, Role } from '../../../contract';

import { Composer } from './composer';

function ReadyLink({ name, link, onDone }: { name: string; link: string; onDone: () => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      toast.error("The link wasn't copied", { description: 'Select it and copy it yourself.' });
    }
  };
  return (
    // Whoever has the link can join, so a browser agent doesn't get to read it.
    <section aria-label="Invitation link" className="pt-14 pb-2" data-agent-secret>
      <Sentence
        as="h2"
        className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.25] tracking-[-0.035em]"
      >
        Send <Value>{name}</Value> this link
      </Sentence>
      <div className="mt-6 flex max-w-2xl flex-wrap gap-2">
        <Input
          readOnly
          aria-label="Link"
          value={link}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          className="h-10 min-w-56 flex-1 rounded-[10px] px-3 font-mono text-sm"
        />
        <Button size="lg" className="h-10 rounded-[10px] px-4.5" onClick={() => void copy()}>
          Copy link
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="h-10 rounded-[10px] px-4 text-muted-foreground"
          onClick={onDone}
        >
          Done
        </Button>
      </div>
      <p className="mt-4 max-w-[58ch] text-sm text-balance text-muted-foreground">
        It lets one person in, within a week. Copy it now, because nothing can show it again.
      </p>
    </section>
  );
}

/** Invites someone to a personal server, and shows the link to send them. */
export function Invite({
  organization,
  open,
  onClose,
}: {
  organization: Membership;
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('reader');
  const reloadAccounts = useReloadAccounts();
  const invitation = useMutation({
    mutationFn: () => createInvitation(organization.id, { name: name.trim(), role }),
    onSuccess: reloadAccounts,
    onError: (error) => {
      toast.error("That didn't work", { description: error.message });
    },
  });
  const close = () => {
    invitation.reset();
    setName('');
    onClose();
  };
  if (invitation.data !== undefined) {
    return <ReadyLink name={name.trim()} link={invitation.data} onDone={close} />;
  }
  return (
    <Composer
      label="Invitation details"
      open={open}
      submit="Create a link"
      consequence={`Creates a link that gives someone access to ${organization.name}`}
      ready={name.trim() !== '' && !invitation.isPending}
      onCancel={close}
      onSubmit={() => {
        invitation.mutate();
      }}
    >
      Invite{' '}
      <Blank label="Their name" value={name} placeholder="someone" onChange={setName} autoFocus />{' '}
      as {articleFor(role)}{' '}
      <Pick label="New person's role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
    </Composer>
  );
}
