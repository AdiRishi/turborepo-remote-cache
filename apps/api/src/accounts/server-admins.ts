import type { Accounts } from './accounts';

/** Tells who is a server admin. A company lists them in ADMIN_EMAILS, and setup codes make personal ones. */
export const readServerAdmins = async ({ config, db }: Accounts) => {
  if (config.kind === 'company') {
    return ({ email }: { id: string; email: string }) => config.adminEmails.includes(email);
  }
  const { rows } = await db.sql<{ rows: { user_id: string }[] }>`SELECT user_id FROM server_admins`;
  const ids = new Set(rows.map(({ user_id }) => user_id));
  return ({ id }: { id: string; email: string }) => ids.has(id);
};
