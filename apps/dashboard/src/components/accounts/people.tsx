import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Input } from '@/components/ui/input';
import { Blank, Pick } from '@/components/ui/sentence';
import { articleFor, organizationPath, peopleQuery, ROLE_OPTIONS, useChange } from '@/lib/accounts';

import type { Membership, Role, Viewer } from '../../../contract';

import { Composer } from './composer';
import { PageTitle } from './page-title';
import { PersonRow } from './person-row';

const SEARCHABLE = 8;

export function People({ viewer, organization }: { viewer: Viewer; organization: Membership }) {
  const { data: people } = useSuspenseQuery(peopleQuery(organization.id));
  const change = useChange();
  const [composing, setComposing] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('reader');
  const [query, setQuery] = useState('');
  const searchable = people.length > SEARCHABLE;
  const needle = searchable ? query.trim().toLowerCase() : '';
  const shown = people.filter(
    (person) => person.name.toLowerCase().includes(needle) || person.email.includes(needle),
  );
  return (
    <>
      <PageTitle
        count={people.length}
        unit={people.length === 1 ? 'person' : 'people'}
        description="Readers download cached results. Writers also upload them. Admins also manage people."
        action={{
          label: 'Add someone',
          onClick: () => {
            setComposing(true);
          },
        }}
      />
      <Composer
        label="Person details"
        open={composing}
        submit="Add to organization"
        consequence={`Gives ${email.trim()} access to ${organization.name}`}
        ready={/^\S+@\S+\.\S+$/u.test(email.trim()) && !change.isPending}
        onCancel={() => {
          setComposing(false);
        }}
        onSubmit={() => {
          change.mutate(
            {
              method: 'POST',
              path: `${organizationPath(organization.id)}/people`,
              body: { email: email.trim(), role },
              done: `${email.trim()} added`,
            },
            {
              onSuccess: () => {
                setComposing(false);
                setEmail('');
              },
            },
          );
        }}
      >
        Add{' '}
        <Blank
          label="Email address"
          value={email}
          placeholder="name@example.com"
          onChange={setEmail}
          autoFocus
        />{' '}
        as {articleFor(role)}{' '}
        <Pick label="New person's role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
      </Composer>
      <div className="mt-12 border-b pb-4">
        {searchable ? (
          <Input
            type="search"
            aria-label="Find a person"
            placeholder="Find a person"
            value={query}
            onValueChange={setQuery}
            className="sm:w-64"
          />
        ) : null}
      </div>
      <ul aria-label="People">
        {shown.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            organization={organization}
            you={person.id === viewer.id}
          />
        ))}
      </ul>
      {shown.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">
          {people.length === 0
            ? 'No one is in this organization yet. Add someone by their email address.'
            : `No one here matches “${query.trim()}”.`}
        </p>
      ) : null}
    </>
  );
}
