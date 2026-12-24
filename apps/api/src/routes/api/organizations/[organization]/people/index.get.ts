import type { Person } from '@turborepo-remote-cache/dashboard/contract';

import { defineHandler } from 'nitro';

import { listPeople } from '../../../../../accounts/people';
import { accountLabel } from '../../../../../accounts/personal-address';
import { accountsOf, organizationOf } from '../../../../../accounts/request';
import { readServerAdmins } from '../../../../../accounts/server-admins';

export default defineHandler(async (event): Promise<Person[]> => {
  const accounts = accountsOf(event);
  const people = await listPeople(accounts.db, organizationOf(event).id);
  const isServerAdmin = await readServerAdmins(accounts);
  return people.map(({ id, name, email, role, signedIn }) => {
    const serverAdmin = isServerAdmin({ id, email });
    return {
      id,
      name,
      account: accountLabel(email),
      role: serverAdmin ? 'admin' : role,
      signedIn,
      serverAdmin,
    };
  });
});
