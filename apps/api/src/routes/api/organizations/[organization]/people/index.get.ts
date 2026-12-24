import type { Person } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { listPeople } from '../../../../../accounts/people';
import { accountsOf, organizationOf } from '../../../../../accounts/request';

export default defineHandler(async (event): Promise<Person[]> => {
  const { config, db } = accountsOf(event);
  const people = await listPeople(db, organizationOf(event).id);
  return people.map((person) => {
    const serverAdmin = config.adminEmails.includes(person.email);
    return Object.assign(person, { serverAdmin }, serverAdmin && { role: 'admin' as const });
  });
});
