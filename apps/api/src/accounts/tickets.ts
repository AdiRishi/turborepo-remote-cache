import type { Role } from '@turborepo-remote-cache/dashboard/contract';

import { DEFAULT_ORGANIZATION } from '@turborepo-remote-cache/dashboard/contract';
import { createHash, randomBytes } from 'node:crypto';
import * as v from 'valibot';

import type { PersonalConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { addMember, recordActivity } from './people';

export const TicketBody = v.object({
  ticket: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(200)),
});

export const PersonName = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(60));

const INVITATION_LASTS = 7 * 24 * 60 * 60 * 1000;

/** Only this is stored, so nobody who reads the database can join with what they find. */
export const hashTicket = (ticket: string) =>
  createHash('sha256').update(ticket).digest('base64url');

const TICKET_HEADER = 'x-remote-cache-ticket';

/** Carries the ticket of someone who signs in with a passkey through Better Auth, to where they are let in. */
export const withTicket = (source: HeadersInit, ticket: string) => {
  const headers = new Headers(source);
  headers.set(TICKET_HEADER, encodeURIComponent(ticket));
  return headers;
};

export const readTicketHeader = (headers: Headers | undefined) => {
  const ticket = headers?.get(TICKET_HEADER);
  return ticket ? hashTicket(decodeURIComponent(ticket)) : undefined;
};

const isSetupCode = ({ setupCode }: PersonalConfig, hash: string) =>
  setupCode !== undefined && hashTicket(setupCode) === hash;

const setupCodeUser = async (db: Database, hash: string) => {
  const { rows } = await db.sql<{ rows: { user_id: string }[] }>`
    SELECT user_id FROM server_admins WHERE ticket = ${hash}`;
  return rows[0]?.user_id;
};

/** Whether `SETUP_CODE` is set and nobody has used it yet. Each code works once. */
export const isSetupOpen = async ({ setupCode }: PersonalConfig, db: Database) =>
  setupCode !== undefined && (await setupCodeUser(db, hashTicket(setupCode))) === undefined;

export type Ticket =
  | { kind: 'setup' }
  | { kind: 'invitation'; name: string; role: Role; organization: string; invitedBy: string };

/** What someone can join with a ticket: the setup code, or the secret part of an invitation link. */
export const findTicket = async (
  config: PersonalConfig,
  db: Database,
  hash: string,
): Promise<Ticket | undefined> => {
  if (isSetupCode(config, hash)) {
    return (await isSetupOpen(config, db)) ? { kind: 'setup' } : undefined;
  }
  const { rows } = await db.sql<{
    rows: { name: string; role: Role; organization: string; invitedBy: string }[];
  }>`SELECT invitations.name, invitations.role, organizations.name AS organization,
      invitations.invited_by AS "invitedBy" FROM invitations
    JOIN organizations ON organizations.id = invitations.organization_id
    WHERE ticket = ${hash} AND used_by IS NULL AND expires_at > ${Date.now()}`;
  return rows[0] && { kind: 'invitation', ...rows[0] };
};

const becomeServerAdmin = async (
  db: Database,
  hash: string,
  person: { id: string; name: string },
) => {
  await db.sql`INSERT INTO server_admins (ticket, user_id) VALUES (${hash}, ${person.id})
    ON CONFLICT (ticket) DO NOTHING`;
  if ((await setupCodeUser(db, hash)) !== person.id) {
    return false;
  }
  await addMember(db, { organization: DEFAULT_ORGANIZATION, user: person.id, role: 'admin' });
  await recordActivity(db, {
    id: `setup-${hash}`,
    organization: DEFAULT_ORGANIZATION,
    actor: person.name,
    change: { kind: 'server-admin-joined', subject: person.name },
  });
  return true;
};

/**
 * Uses a ticket up for one person, and returns whether they got it. The first person wins when two use it at
 * once, and the same person can repeat this if it stopped halfway. An invitation stays unused when they are in
 * its organization already.
 */
export const redeemTicket = async (
  config: PersonalConfig,
  db: Database,
  hash: string,
  person: { id: string; name: string },
) => {
  if (isSetupCode(config, hash)) {
    return becomeServerAdmin(db, hash, person);
  }
  const { rows } = await db.sql<{ rows: { id: string; organization_id: string; role: Role }[] }>`
    UPDATE invitations SET used_by = ${person.id}
    WHERE ticket = ${hash} AND expires_at > ${Date.now()} AND (used_by = ${person.id} OR (used_by IS NULL AND NOT EXISTS (
      SELECT 1 FROM members WHERE members.organization_id = invitations.organization_id
        AND members.user_id = ${person.id}
    ) AND NOT EXISTS (SELECT 1 FROM server_admins WHERE user_id = ${person.id})))
    RETURNING id, organization_id, role`;
  const [invitation] = rows;
  if (!invitation) {
    return false;
  }
  const { id, organization_id: organization, role } = invitation;
  await addMember(db, { organization, user: person.id, role });
  await recordActivity(db, {
    id: `joined-${id}`,
    organization,
    actor: person.name,
    change: { kind: 'person-joined', subject: person.name, role },
  });
  // Last, and gone for good, so that someone an admin removes can't come back with the link they used.
  await db.sql`DELETE FROM invitations WHERE id = ${id}`;
  return true;
};

/** Creates an invitation, and returns the secret that goes in its link. Nothing can show it again. */
export const createInvitation = async (
  db: Database,
  {
    organization,
    role,
    name,
    invitedBy,
  }: { organization: string; role: Role; name: string; invitedBy: string },
) => {
  const ticket = randomBytes(24).toString('base64url');
  await db.sql`INSERT INTO invitations (id, ticket, organization_id, role, name, invited_by, expires_at)
    VALUES (${crypto.randomUUID()}, ${hashTicket(ticket)}, ${organization}, ${role}, ${name}, ${invitedBy},
      ${Date.now() + INVITATION_LASTS})`;
  return ticket;
};

/** The invitations that still work, the newest first. */
export const listInvitations = async (db: Database, organization: string) => {
  const { rows } = await db.sql<{
    rows: { id: string; name: string; role: Role; expiresAt: number | string }[];
  }>`SELECT id, name, role, expires_at AS "expiresAt" FROM invitations
    WHERE organization_id = ${organization} AND used_by IS NULL AND expires_at > ${Date.now()}
    ORDER BY expires_at DESC, id`;
  // PostgreSQL returns BIGINT as a string.
  return rows.map(({ id, name, role, expiresAt }) => ({
    id,
    name,
    role,
    expiresAt: Number(expiresAt),
  }));
};

/** Cancels an invitation nobody has used, and returns whose it was. */
export const cancelInvitation = async (db: Database, organization: string, id: string) => {
  const { rows } = await db.sql<{ rows: { name: string }[] }>`
    DELETE FROM invitations WHERE id = ${id} AND organization_id = ${organization} AND used_by IS NULL
    RETURNING name`;
  return rows[0]?.name;
};
