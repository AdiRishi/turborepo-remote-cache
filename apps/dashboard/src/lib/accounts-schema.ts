import * as v from 'valibot';

import type { ActivityEntry, Person, ServerOverview, Session } from '../../contract';

import { ActivityChangeSchema, ROLES } from '../../contract';

const role = v.picklist(ROLES);

/** Parses the bodies of the accounts API, which cross the network into the page. */
export const SessionSchema = v.variant('accounts', [
  v.object({ accounts: v.literal(false) }),
  v.object({
    accounts: v.literal(true),
    provider: v.string(),
    inviteOnly: v.boolean(),
    viewer: v.nullable(
      v.object({
        id: v.string(),
        name: v.string(),
        email: v.string(),
        serverAdmin: v.boolean(),
        organizations: v.array(v.object({ id: v.string(), name: v.string(), role })),
      }),
    ),
  }),
]) satisfies v.GenericSchema<unknown, Session>;

export const PeopleSchema = v.array(
  v.object({
    id: v.string(),
    name: v.string(),
    email: v.string(),
    role,
    signedIn: v.boolean(),
    serverAdmin: v.boolean(),
  }),
) satisfies v.GenericSchema<unknown, Person[]>;

export const ActivitySchema = v.array(
  v.object({
    id: v.string(),
    at: v.number(),
    actor: v.string(),
    change: ActivityChangeSchema,
  }),
) satisfies v.GenericSchema<unknown, ActivityEntry[]>;

export const ServerSchema = v.object({
  organizations: v.array(v.object({ id: v.string(), name: v.string(), people: v.number() })),
  people: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      email: v.string(),
      organizations: v.array(v.string()),
      serverAdmin: v.boolean(),
      blocked: v.boolean(),
    }),
  ),
  signIn: v.object({
    provider: v.string(),
    issuer: v.string(),
    domains: v.nullable(v.array(v.string())),
    admins: v.array(v.string()),
  }),
}) satisfies v.GenericSchema<unknown, ServerOverview>;
