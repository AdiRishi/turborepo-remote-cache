import { betterAuth } from 'better-auth';

import type { PersonalConfig } from '../utils/config';
import type { Database } from '../utils/stats';
import type { SignedInPerson } from './auth';

import { commonOptions } from './auth';
import { listMemberships } from './people';
import { githubSignIn, notInvited, refuseUninvited, ticketFromGitHub } from './personal-github';
import { passkeySignIn } from './personal-passkeys';
import { readServerAdmins } from './server-admins';
import { redeemTicket } from './tickets';

/** Uses the ticket someone brought, then refuses them unless they belong somewhere. */
const admitToPersonal = async (config: PersonalConfig, db: Database, person: SignedInPerson) => {
  const ticket = await ticketFromGitHub();
  if (ticket !== undefined) {
    await redeemTicket(config, db, ticket, person);
  }
  const isServerAdmin = await readServerAdmins({ config, db });
  if (!isServerAdmin(person) && (await listMemberships(db, person.id)).length === 0) {
    throw notInvited(person.email);
  }
};

export const personalOptions = (config: PersonalConfig, db: Database) => ({
  ...commonOptions(config, db, (person) => admitToPersonal(config, db, person)),
  account: { updateAccountOnSignIn: false, accountLinking: { enabled: false } },
  user: { validateUserInfo: refuseUninvited(config, db) },
  socialProviders: githubSignIn(config),
  plugins: [passkeySignIn(config, db)],
});

export const createPersonalAuth = (config: PersonalConfig, db: Database) =>
  betterAuth(personalOptions(config, db));
