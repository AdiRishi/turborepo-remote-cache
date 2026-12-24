import type { Membership, Viewer } from '@turborepo-remote-cache/dashboard/contract';
import type { H3Event } from 'nitro';

import type { Database } from '../utils/stats';
import type { Accounts } from './accounts';

import { isAccepted } from './accepted';
import { useAuth } from './instances';
import { isBlocked, listMemberships } from './people';
import { accountLabel } from './personal-address';
import { readServerAdmins } from './server-admins';

const listOrganizations = async (db: Database): Promise<Membership[]> => {
  const { rows } = await db.sql<{ rows: { id: string; name: string }[] }>`
    SELECT id, name FROM organizations ORDER BY created_at, id`;
  return rows.map(({ id, name }) => ({ id, name, role: 'admin' }));
};

/** The person this request's session cookie belongs to, unless they could no longer sign in. */
export const readViewer = async (
  event: H3Event,
  accounts: Accounts,
): Promise<Viewer | undefined> => {
  const auth = await useAuth(accounts);
  const session = await auth.api.getSession({ headers: new Headers(event.req.headers) });
  if (!session) {
    return undefined;
  }
  const { id, name, email } = session.user;
  if (!isAccepted(accounts.config, email) || (await isBlocked(accounts.db, id))) {
    return undefined;
  }
  const serverAdmin = (await readServerAdmins(accounts))({ id, email });
  return {
    id,
    name,
    account: accountLabel(email),
    passkeys: accounts.config.kind === 'personal' && accounts.config.passkeys,
    serverAdmin,
    organizations: serverAdmin
      ? await listOrganizations(accounts.db)
      : await listMemberships(accounts.db, id),
  };
};
