import * as v from 'valibot';

/** What a person can do in an organization, from least to most. */
export const ROLES = ['reader', 'writer', 'admin'] as const;

export type Role = (typeof ROLES)[number];

export interface Membership {
  id: string;
  name: string;
  role: Role;
}

/** The person who is signed in. A server admin is an admin of every organization. */
export interface Viewer {
  id: string;
  name: string;
  /** What tells them apart from someone with the same name: an email address, `@username` or `Passkey`. */
  account: string;
  /** Whether they can sign in with passkeys, and so manage theirs. */
  passkeys: boolean;
  serverAdmin: boolean;
  organizations: Membership[];
}

/** How people sign in. A server uses their company's provider, or GitHub and passkeys, but never both. */
export type SignInMethods =
  | {
      kind: 'company';
      /** Names the account people sign in with. */
      provider: string;
      /** Whether an admin has to add people before they can sign in. */
      inviteOnly: boolean;
    }
  | {
      kind: 'personal';
      github: boolean;
      passkeys: boolean;
      /** Whether the setup code can still make someone a server admin. */
      setup: boolean;
    };

/** The body of `GET /api/session`. */
export type Session =
  | { accounts: false }
  | { accounts: true; signIn: SignInMethods; viewer: Viewer | null };

/** What someone can join with an invitation link or the setup code, from `POST /api/auth/ticket`. */
export type Invitation =
  | { kind: 'setup' }
  | { kind: 'invitation'; name: string; role: Role; organization: string; invitedBy: string };

/** An invitation link that nobody has used yet. The server can't show the link itself again. */
export interface PendingInvitation {
  id: string;
  name: string;
  role: Role;
  expiresAt: number;
}

/** What a key can do with an organization's cache. */
export const KEY_ROLES = ['reader', 'writer'] as const satisfies readonly Role[];

export type KeyRole = (typeof KEY_ROLES)[number];

/** How many days a new key can last. An organization's own keys may also last until someone revokes them. */
export const KEY_DAYS = [30, 90, 365] as const;

/** What `turbo` sends as its token. The server can't show the key itself again. */
export interface Key {
  id: string;
  name: string;
  role: KeyRole;
  /** The key's last characters, or nothing when it is too short to show any. */
  hint: string;
  /** Whether it can also run cleanup, as `TURBO_TOKEN` could before accounts were on. */
  cleanup: boolean;
  /** The person it belongs to, or `null` when it belongs to the organization. */
  owner: { id: string; name: string } | null;
  createdAt: number;
  expiresAt: number | null;
  /** When it was last used, to the day. */
  lastUsedAt: number | null;
}

/** Lets a repository's GitHub Actions workflows get keys that last for one job, so none has to be stored. */
export interface CiRule {
  id: string;
  /** `owner/name`, in lower case. */
  repository: string;
  /** The only branch it applies to, or `null` for every workflow of the repository, pull requests included. */
  branch: string | null;
  role: KeyRole;
}

/** One of the viewer's own passkeys. */
export interface Passkey {
  id: string;
  /** What browsers and password managers know it by. */
  credentialId: string;
  /** The password manager or device that keeps it, when the server recognizes it. */
  name: string | null;
  addedAt: number;
}

/** Someone in an organization. */
export interface Person {
  id: string;
  name: string;
  /** An email address, `@username` or `Passkey`, as in `Viewer`. */
  account: string;
  role: Role;
  /** Whether they have ever signed in. An admin of a company's server can add someone before they do. */
  signedIn: boolean;
  /** Server admins are admins everywhere, so their role can't change here. */
  serverAdmin: boolean;
}

const subject = v.string();

/**
 * A change to who can do what. `subject` names the person or organization that changed, as it was when it
 * happened. The server stores this shape and the dashboard reads it, so both parse it with this schema.
 */
export const ActivityChangeSchema = v.variant('kind', [
  v.object({ kind: v.literal('organization-created'), subject }),
  v.object({ kind: v.literal('organization-renamed'), subject, name: v.string() }),
  v.object({ kind: v.literal('person-joined'), subject, role: v.picklist(ROLES) }),
  v.object({ kind: v.literal('server-admin-joined'), subject }),
  v.object({ kind: v.literal('person-invited'), subject, role: v.picklist(ROLES) }),
  v.object({ kind: v.literal('invitation-cancelled'), subject }),
  v.object({ kind: v.literal('person-added'), subject, role: v.picklist(ROLES) }),
  v.object({ kind: v.literal('person-role-changed'), subject, role: v.picklist(ROLES) }),
  v.object({ kind: v.literal('person-removed'), subject }),
  v.object({ kind: v.literal('key-created'), subject, role: v.picklist(KEY_ROLES) }),
  v.object({ kind: v.literal('key-revoked'), subject }),
  v.object({ kind: v.literal('ci-allowed'), subject, role: v.picklist(KEY_ROLES) }),
  v.object({ kind: v.literal('ci-stopped'), subject }),
  v.object({ kind: v.literal('person-blocked'), subject }),
  v.object({ kind: v.literal('person-unblocked'), subject }),
]);

export type ActivityChange = v.InferOutput<typeof ActivityChangeSchema>;

export interface ActivityEntry {
  id: string;
  at: number;
  /** The name of the person who made the change. */
  actor: string;
  change: ActivityChange;
}

/** The body of `GET /api/server`, for server admins. */
export interface ServerOverview {
  organizations: { id: string; name: string; people: number }[];
  people: {
    id: string;
    name: string;
    account: string;
    organizations: string[];
    serverAdmin: boolean;
    blocked: boolean;
  }[];
  signIn:
    | {
        kind: 'company';
        provider: string;
        issuer: string;
        /** The domains whose addresses can sign in, or `null` when only people an admin has added can. */
        domains: string[] | null;
        admins: string[];
      }
    | { kind: 'personal'; github: boolean; passkeys: boolean };
}

/** The organization that existing artifacts and stats belong to. */
export const DEFAULT_ORGANIZATION = 'default';

/** The time windows `GET /stats` accepts in its `range` query parameter. */
export const STATS_RANGES = ['24h', '7d', '30d', '90d'] as const;

export type StatsRange = (typeof STATS_RANGES)[number];

/** Cache activity summed over a time bucket, a team, or a whole range. */
export interface Activity {
  localHits: number;
  localMisses: number;
  remoteHits: number;
  remoteMisses: number;
  /** Task time that local cache hits replayed instead of running. */
  localTimeSavedMs: number;
  /** Task time that remote cache hits replayed instead of running. */
  remoteTimeSavedMs: number;
  runs: number;
  /** Runs that `turbo` reported from a CI provider. */
  ciRuns: number;
  /** Runs that `turbo` reported an AI coding agent started. */
  agentRuns: number;
  uploads: number;
  uploadedBytes: number;
  /** Run time of the tasks that missed and uploaded their artifacts, as `turbo` reports with each upload. */
  runTimeMs: number;
  downloads: number;
  downloadedBytes: number;
}

export interface ActivityPoint extends Activity {
  /** The start of the bucket, in milliseconds since the epoch. Buckets are UTC hours or days. */
  start: number;
}

export interface TeamActivity extends Activity {
  team: string;
  /** Artifacts the team had stored at the latest storage snapshot, plus an estimate of its uploads since. */
  storedArtifacts: number;
  storedBytes: number;
  /** Time saved in each bucket of the range, aligned with `Stats.series`. */
  timeSavedSeries: number[];
}

export interface Share {
  name: string;
  count: number;
}

export interface StorageSnapshot {
  takenAt: number;
  artifacts: number;
  bytes: number;
}

export interface Stats {
  enabled: true;
  generatedAt: number;
  range: {
    name: StatsRange;
    from: number;
    to: number;
    bucketMs: number;
  };
  /** Activity in the range, then in the range of the same length just before it. */
  totals: { current: Activity; previous: Activity };
  series: ActivityPoint[];
  allTime: {
    timeSavedMs: number;
    /** When the first cache event was recorded, or `null` before there is one. */
    since: number | null;
  };
  storage: {
    expirationHours: number;
    latest: StorageSnapshot | null;
    /**
     * What is stored now: the latest snapshot plus the uploads since. An artifact uploaded again counts twice,
     * so it can read high. It is `null` when nothing was uploaded since the snapshot, or there is none.
     */
    estimate: StorageSnapshot | null;
    history: StorageSnapshot[];
  };
  teams: TeamActivity[];
  clients: {
    /** Runs by CI provider. Local runs are named `local`. */
    ci: Share[];
    /** Runs by AI coding agent. */
    agents: Share[];
    /** Artifact requests by `turbo` version. */
    versions: Share[];
    /** Artifact requests by operating system and architecture. */
    platforms: Share[];
  };
}

/** The body of `GET /stats`. */
export type StatsResponse = Stats | { enabled: false };
