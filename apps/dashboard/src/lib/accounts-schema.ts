import * as v from 'valibot';

import type {
  ActivityEntry,
  CiRule,
  Invitation,
  Key,
  Passkey,
  PendingInvitation,
  Person,
  ServerOverview,
  Session,
} from '../../contract';

import { ActivityChangeSchema, KEY_ROLES, ROLES } from '../../contract';

const role = v.picklist(ROLES);

/** Parses the bodies of the accounts API, which cross the network into the page. */
export const SessionSchema = v.variant('accounts', [
  v.object({ accounts: v.literal(false) }),
  v.object({
    accounts: v.literal(true),
    signIn: v.variant('kind', [
      v.object({
        kind: v.literal('company'),
        provider: v.string(),
        inviteOnly: v.boolean(),
      }),
      v.object({
        kind: v.literal('personal'),
        github: v.boolean(),
        passkeys: v.boolean(),
        setup: v.boolean(),
      }),
    ]),
    viewer: v.nullable(
      v.object({
        id: v.string(),
        name: v.string(),
        account: v.string(),
        passkeys: v.boolean(),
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
    account: v.string(),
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
      account: v.string(),
      organizations: v.array(v.string()),
      serverAdmin: v.boolean(),
      blocked: v.boolean(),
    }),
  ),
  signIn: v.variant('kind', [
    v.object({
      kind: v.literal('company'),
      provider: v.string(),
      issuer: v.string(),
      domains: v.nullable(v.array(v.string())),
      admins: v.array(v.string()),
    }),
    v.object({ kind: v.literal('personal'), github: v.boolean(), passkeys: v.boolean() }),
  ]),
}) satisfies v.GenericSchema<unknown, ServerOverview>;

export const InvitationSchema = v.variant('kind', [
  v.object({ kind: v.literal('setup') }),
  v.object({
    kind: v.literal('invitation'),
    name: v.string(),
    role,
    organization: v.string(),
    invitedBy: v.string(),
  }),
]) satisfies v.GenericSchema<unknown, Invitation>;

export const PendingInvitationsSchema = v.array(
  v.object({ id: v.string(), name: v.string(), role, expiresAt: v.number() }),
) satisfies v.GenericSchema<unknown, PendingInvitation[]>;

export const PasskeysSchema = v.array(
  v.object({
    id: v.string(),
    credentialId: v.string(),
    name: v.nullable(v.string()),
    addedAt: v.number(),
  }),
) satisfies v.GenericSchema<unknown, Passkey[]>;

export const KeysSchema = v.array(
  v.object({
    id: v.string(),
    name: v.string(),
    role: v.picklist(KEY_ROLES),
    hint: v.string(),
    cleanup: v.boolean(),
    owner: v.nullable(v.object({ id: v.string(), name: v.string() })),
    createdAt: v.number(),
    expiresAt: v.nullable(v.number()),
    lastUsedAt: v.nullable(v.number()),
  }),
) satisfies v.GenericSchema<unknown, Key[]>;

export const CiRulesSchema = v.array(
  v.object({
    id: v.string(),
    repository: v.string(),
    branch: v.nullable(v.string()),
    role: v.picklist(KEY_ROLES),
  }),
) satisfies v.GenericSchema<unknown, CiRule[]>;
