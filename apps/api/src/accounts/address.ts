import type { CompanyConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { PROVIDER } from './provider';

/** Where an address goes when the company gives it to someone else, until its person signs in with a new one. */
const FORMER_HOST = 'former.invalid';

export const isFormerAddress = (email: string) => email.endsWith(`@${FORMER_HOST}`);

/** Whether the server's settings accept this address. Without a list of domains, they accept any. */
export const isAllowedEmail = ({ allowedDomains }: CompanyConfig, email: string) =>
  allowedDomains?.includes(email.slice(email.lastIndexOf('@') + 1).toLowerCase()) ?? true;

/** Whether someone nobody has added may join. Without a list of domains, only server admins may. */
export const mayJoin = ({ allowedDomains, adminEmails }: CompanyConfig, email: string) =>
  allowedDomains !== undefined || adminEmails.includes(email.toLowerCase());

/** Whether the provider says that nobody has confirmed this address. Some send the claim as text. */
export const isUnverified = (profile: Record<string, unknown> | undefined) =>
  String(profile?.email_verified) === 'false';

/** Gives a person what an admin gave their new address, then deletes the invitation. */
const acceptInvitation = async (db: Database, invitation: string, person: string) => {
  await db.sql`INSERT INTO members (organization_id, user_id, role)
    SELECT organization_id, ${person}, role FROM members WHERE user_id = ${invitation}
    ON CONFLICT (organization_id, user_id) DO UPDATE SET role = excluded.role`;
  await db.sql`INSERT INTO blocked_users (user_id, blocked_at)
    SELECT ${person}, blocked_at FROM blocked_users WHERE user_id = ${invitation}
    ON CONFLICT (user_id) DO NOTHING`;
  await db.sql`DELETE FROM members WHERE user_id = ${invitation}`;
  // Last, because this is what stops the next sign-in from doing it again.
  await db.sql`DELETE FROM "user" WHERE "id" = ${invitation}`;
};

/** A provider's own ID for someone can mean another person at the next provider, so we store it with its source. */
const accountPrefix = ({ issuer, clientId }: CompanyConfig) => `${issuer} ${clientId} `;

export const accountIdOf = (config: CompanyConfig, subject: string) =>
  accountPrefix(config) + subject;

/**
 * Makes sure that `email` leads to the person the provider knows as `subject`, and to nobody else. Better Auth
 * matches people by address when it doesn't know the subject, but a company can give an address to someone new.
 */
export const settleAddress = async (
  config: CompanyConfig,
  db: Database,
  { subject, email }: { subject: string; email: string },
) => {
  const people = await db.sql<{ rows: { id: string }[] }>`
    SELECT "userId" AS id FROM "account"
    WHERE "providerId" = ${PROVIDER} AND "accountId" = ${accountIdOf(config, subject)}`;
  const owners = await db.sql<{ rows: { id: string; account: string | null }[] }>`
    SELECT "user"."id" AS id, "account"."accountId" AS account FROM "user"
    LEFT JOIN "account" ON "account"."userId" = "user"."id" AND "account"."providerId" = ${PROVIDER}
    WHERE "user"."email" = ${email}`;
  const [person] = people.rows;
  const [owner] = owners.rows;
  if (!owner || owner.id === person?.id) {
    return;
  }
  const accounts = owners.rows.flatMap(({ account }) => account ?? []);
  if (person && accounts.length === 0) {
    await acceptInvitation(db, owner.id, person.id);
    return;
  }
  // Better Auth links someone new to an invitation. It also links the person who had this address at the
  // company's previous provider, where everyone had a different subject.
  if (person || accounts.some((account) => account.startsWith(accountPrefix(config)))) {
    // The owner has a new address, so they sign in again to bring it.
    await db.sql`DELETE FROM "session" WHERE "userId" = ${owner.id}`;
    // Last, because this is what stops the next sign-in from doing it again.
    await db.sql`UPDATE "user" SET "email" = ${`${owner.id}@${FORMER_HOST}`}
      WHERE "id" = ${owner.id} AND "email" = ${email}`;
  }
};
