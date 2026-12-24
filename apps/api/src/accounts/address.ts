import type { AccountsConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { PROVIDER } from './provider';

export const isAllowedEmail = ({ allowedDomains }: AccountsConfig, email: string) =>
  allowedDomains.includes(email.slice(email.lastIndexOf('@') + 1).toLowerCase());

/** Whether the provider says that nobody has confirmed this address. Some send the claim as text. */
export const isUnverified = (profile: Record<string, unknown> | undefined) =>
  String(profile?.email_verified) === 'false';

/** Gives a person what an admin gave their new address, then deletes the invitation. */
const acceptInvitation = async (db: Database, invitation: string, person: string) => {
  await db.sql`INSERT INTO members (organization_id, user_id, role)
    SELECT organization_id, ${person}, role FROM members WHERE user_id = ${invitation}
    ON CONFLICT (organization_id, user_id) DO NOTHING`;
  await db.sql`INSERT INTO blocked_users (user_id, blocked_at)
    SELECT ${person}, blocked_at FROM blocked_users WHERE user_id = ${invitation}
    ON CONFLICT (user_id) DO NOTHING`;
  await db.sql`DELETE FROM members WHERE user_id = ${invitation}`;
  // Last, because this is what stops the next sign-in from doing it again.
  await db.sql`DELETE FROM "user" WHERE "id" = ${invitation}`;
};

/**
 * Makes sure that `email` leads to the person the provider knows as `subject`, and to nobody else. Better Auth
 * matches people by address when it doesn't know the subject, but a company can give an address to someone new.
 */
export const settleAddress = async (
  db: Database,
  { subject, email }: { subject: string; email: string },
) => {
  const owners = await db.sql<{ rows: { id: string; subject: string | null }[] }>`
    SELECT "user"."id" AS id, "account"."accountId" AS subject FROM "user"
    LEFT JOIN "account" ON "account"."userId" = "user"."id" AND "account"."providerId" = ${PROVIDER}
    WHERE "user"."email" = ${email}`;
  const [owner] = owners.rows;
  if (!owner || owner.subject === subject) {
    return;
  }
  if (owner.subject !== null) {
    // The owner has a new address, which arrives when they next sign in.
    await db.sql`UPDATE "user" SET "email" = ${`${owner.id}@former.invalid`} WHERE "id" = ${owner.id}`;
    return;
  }
  const people = await db.sql<{ rows: { id: string }[] }>`
    SELECT "userId" AS id FROM "account" WHERE "providerId" = ${PROVIDER} AND "accountId" = ${subject}`;
  const [person] = people.rows;
  // Without a person, this is the first sign-in of whoever was invited, and Better Auth links the two.
  if (person) {
    await acceptInvitation(db, owner.id, person.id);
  }
};
