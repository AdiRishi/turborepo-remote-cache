import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Input } from '@/components/ui/input';
import { peopleQuery } from '@/lib/accounts';

import type { Membership, Viewer } from '../../../contract';

import { AddPerson } from './add-person';
import { Invitations } from './invitations';
import { Invite } from './invite';
import { PageTitle } from './page-title';
import { PersonRow } from './person-row';

const SEARCHABLE = 8;

export function People({
  viewer,
  organization,
  invites,
}: {
  viewer: Viewer;
  organization: Membership;
  /** Whether people join with a link, and not by the email address an admin adds. */
  invites: boolean;
}) {
  const { data: people } = useSuspenseQuery(peopleQuery(organization.id));
  const [composing, setComposing] = useState(false);
  const [query, setQuery] = useState('');
  const searchable = people.length > SEARCHABLE;
  const needle = searchable ? query.trim().toLowerCase() : '';
  const shown = people.filter(
    (person) =>
      person.name.toLowerCase().includes(needle) || person.account.toLowerCase().includes(needle),
  );
  const adding = {
    organization,
    open: composing,
    onClose: () => {
      setComposing(false);
    },
  };
  return (
    <>
      <PageTitle
        count={people.length}
        unit={people.length === 1 ? 'person' : 'people'}
        description="Readers download cached results. Writers also upload them. Admins also manage people."
        action={{
          label: invites ? 'Invite someone' : 'Add someone',
          onClick: () => {
            setComposing(true);
          },
        }}
      />
      {invites ? <Invite {...adding} /> : <AddPerson {...adding} />}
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
            ? `No one is in this organization yet. ${invites ? 'Invite someone with a link.' : 'Add someone by their email address.'}`
            : `No one here matches “${query.trim()}”.`}
        </p>
      ) : null}
      {invites ? <Invitations organization={organization} /> : null}
    </>
  );
}
