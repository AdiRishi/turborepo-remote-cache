import type { Passkey } from '@turborepo-remote-cache/dashboard/contract';

import type { PersonalConfig } from '../utils/config';
import type { Database } from '../utils/stats';

export const listPasskeys = async (db: Database, user: string): Promise<Passkey[]> => {
  const { rows } = await db.sql<{
    rows: { id: string; credentialID: string; name: string | null; createdAt: string | Date }[];
  }>`SELECT "id", "credentialID", "name", "createdAt" FROM "passkey" WHERE "userId" = ${user} ORDER BY "createdAt", "id"`;
  return rows.map(({ id, credentialID, name, createdAt }) => ({
    id,
    credentialId: credentialID,
    name,
    addedAt: new Date(createdAt).getTime(),
  }));
};

/** Removes someone's passkey, unless it is their only way to sign in. */
export const removePasskey = async (
  { config, db }: { config: PersonalConfig; db: Database },
  user: string,
  id: string,
) => {
  const usesGitHub = config.github ? 1 : 0;
  const { rows } = await db.sql<{ rows: unknown[] }>`
    DELETE FROM "passkey" WHERE "id" = ${id} AND "userId" = ${user} AND (
      EXISTS (SELECT 1 FROM "passkey" WHERE "userId" = ${user} AND "id" <> ${id})
      OR (${usesGitHub} = 1 AND EXISTS (SELECT 1 FROM "account" WHERE "userId" = ${user}))
    ) RETURNING "id"`;
  return rows.length > 0;
};
