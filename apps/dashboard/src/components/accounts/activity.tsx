import type { ReactNode } from 'react';

import { useSuspenseQuery } from '@tanstack/react-query';
import { Timeline, TimelineItem, TimelineTime, TimelineTitle } from '@ui-sdk/react/timeline';

import { activityQuery, articleFor } from '@/lib/accounts';

import type { ActivityChange, ActivityEntry, Membership, Role } from '../../../contract';

import { PageTitle } from './page-title';

const SHOWN = 200;

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

const startOfDay = (at: number) => new Date(at).setHours(0, 0, 0, 0);

const dayName = (at: number) => {
  const days = Math.round((startOfDay(Date.now()) - startOfDay(at)) / 86_400_000);
  if (days === 0) {
    return 'Today';
  }
  return days === 1 ? 'Yesterday' : dateFormat.format(at);
};

function Ink({ children }: { children: ReactNode }) {
  return <span className="font-medium text-foreground">{children}</span>;
}

/** A role with its article: "a **writer**". */
function AsRole({ role }: { role: Role }) {
  return (
    <>
      {articleFor(role)} <Ink>{role}</Ink>
    </>
  );
}

function Change({ change }: { change: ActivityChange }) {
  const who = <Ink>{change.subject}</Ink>;
  switch (change.kind) {
    case 'organization-created':
      return <>created {who}</>;
    case 'organization-renamed':
      return (
        <>
          renamed {who} to <Ink>{change.name}</Ink>
        </>
      );
    case 'person-joined':
      return (
        <>
          signed in for the first time and joined as <AsRole role={change.role} />
        </>
      );
    case 'server-admin-joined':
      return <>used the setup code and became a server admin</>;
    case 'person-invited':
      return (
        <>
          invited {who} as <AsRole role={change.role} />
        </>
      );
    case 'invitation-cancelled':
      return <>cancelled the invitation for {who}</>;
    case 'person-added':
      return (
        <>
          added {who} as <AsRole role={change.role} />
        </>
      );
    case 'person-role-changed':
      return (
        <>
          made {who} <AsRole role={change.role} />
        </>
      );
    case 'person-removed':
      return <>removed {who}</>;
    case 'key-created':
      return (
        <>
          created {who}, <AsRole role={change.role} /> key
        </>
      );
    case 'key-revoked':
      return <>revoked the key {who}</>;
    case 'ci-allowed':
      return (
        <>
          let workflows of {who} {change.role === 'writer' ? 'read and write' : 'read'}
        </>
      );
    case 'ci-stopped':
      return <>stopped a rule for workflows of {who}</>;
    case 'person-blocked':
      return <>blocked {who} from the server</>;
    case 'person-unblocked':
      return <>unblocked {who}</>;
  }
}

export function Activity({ organization }: { organization: Membership }) {
  const { data: entries } = useSuspenseQuery(activityQuery(organization.id));
  const days = new Map<string, ActivityEntry[]>();
  for (const entry of entries) {
    const day = dayName(entry.at);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return (
    <>
      <PageTitle
        count={entries.length}
        unit={entries.length === 1 ? 'change' : 'changes'}
        description={
          entries.length === SHOWN
            ? `The latest ${SHOWN} changes to who can use this organization.`
            : 'Who changed access to this organization, and when.'
        }
      />
      <div className="mt-12">
        {[...days].map(([day, changes]) => (
          <section
            key={day}
            aria-label={day}
            className="grid gap-x-12 border-t py-6 lg:grid-cols-4"
          >
            <h2 className="text-sm leading-7 text-muted-foreground">{day}</h2>
            <Timeline aria-label={`Changes, ${day}`} className="space-y-3 lg:col-span-3">
              {changes.map((entry) => (
                <TimelineItem
                  key={entry.id}
                  className="flex items-baseline gap-6 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <TimelineTitle className="min-w-0 flex-1 leading-7 text-pretty text-muted-foreground">
                    <Ink>{entry.actor}</Ink> <Change change={entry.change} />
                  </TimelineTitle>
                  <TimelineTime
                    dateTime={new Date(entry.at).toISOString()}
                    className="shrink-0 text-sm text-muted-foreground tabular-nums"
                  >
                    {timeFormat.format(entry.at)}
                  </TimelineTime>
                </TimelineItem>
              ))}
            </Timeline>
          </section>
        ))}
      </div>
    </>
  );
}
