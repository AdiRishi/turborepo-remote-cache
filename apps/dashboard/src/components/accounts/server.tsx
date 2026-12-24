import type { ReactNode } from 'react';

import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { serverQuery } from '@/lib/accounts';

import type { ServerOverview, Viewer } from '../../../contract';

import { OrganizationComposer } from './organization-composer';
import { PageTitle } from './page-title';
import { ServerPersonRow } from './server-person-row';

type Organization = ServerOverview['organizations'][number];

function Stat({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground tabular-nums">{children}</p>;
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="mt-1 font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

function SignInFacts({ signIn }: { signIn: ServerOverview['signIn'] }) {
  return (
    <dl className="grid gap-x-12 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
      {signIn.kind === 'company' ? (
        <>
          <Fact term="Provider">{signIn.provider}</Fact>
          <Fact term="Issuer">{signIn.issuer}</Fact>
          <Fact term="Accepted addresses">
            {signIn.domains?.join(', ') ?? 'Only people an admin has added'}
          </Fact>
          <Fact term="Server admins">{signIn.admins.join(', ')}</Fact>
        </>
      ) : (
        <>
          <Fact term="Methods">
            {[signIn.passkeys && 'Passkeys', signIn.github && 'GitHub'].filter(Boolean).join(', ')}
          </Fact>
          <Fact term="New people">Only with an invitation link</Fact>
        </>
      )}
    </dl>
  );
}

export function Server({ viewer }: { viewer: Viewer }) {
  const { data } = useSuspenseQuery(serverQuery);
  const { organizations, people, signIn } = data;
  const [editing, setEditing] = useState<{ open: boolean; renaming?: Organization }>({
    open: false,
  });
  return (
    <>
      <PageTitle
        count={organizations.length}
        unit={organizations.length === 1 ? 'organization' : 'organizations'}
        description="Everyone and everything on this server. People only see the organizations they belong to."
        action={{
          label: 'New organization',
          onClick: () => {
            setEditing({ open: true });
          },
        }}
      />
      <OrganizationComposer
        key={editing.renaming?.id ?? 'new'}
        renaming={editing.renaming}
        open={editing.open}
        onClose={() => {
          setEditing((current) => ({ ...current, open: false }));
        }}
      />

      <ul className="mt-12 border-t" aria-label="Organizations">
        {organizations.map((organization) => (
          <li
            key={organization.id}
            className="relative flex flex-wrap items-center gap-x-8 gap-y-1 border-b py-6 last:border-b-0"
          >
            <Link
              to="/people"
              search={{ org: organization.id }}
              className="min-w-0 flex-1 rounded-md text-[clamp(1.25rem,2.4vw,1.75rem)] leading-snug font-semibold tracking-[-0.025em] outline-none after:absolute after:inset-0 hover:underline hover:decoration-foreground/45 hover:underline-offset-[0.18em] focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {organization.name}
            </Link>
            <Stat>
              <span className="font-medium text-foreground">{organization.people}</span>{' '}
              {organization.people === 1 ? 'person' : 'people'}
            </Stat>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Rename ${organization.name}`}
              className="relative -mr-2.5 text-muted-foreground"
              onClick={() => {
                setEditing({ open: true, renaming: organization });
              }}
            >
              Rename
            </Button>
          </li>
        ))}
      </ul>

      <div className="mt-20 space-y-20">
        <Section title="People">
          <ul className="border-t" aria-label="People on this server">
            {people.map((person) => (
              <ServerPersonRow
                key={person.id}
                person={person}
                // ADMIN_EMAILS decides who the admins of a company's server are.
                blockable={
                  person.id !== viewer.id && (signIn.kind === 'personal' || !person.serverAdmin)
                }
              />
            ))}
          </ul>
        </Section>
        <Section title="Sign-in">
          <SignInFacts signIn={signIn} />
          <p className="mt-6 text-sm text-muted-foreground">
            These come from the server’s settings. Change them there, then deploy again.
          </p>
        </Section>
      </div>
    </>
  );
}
