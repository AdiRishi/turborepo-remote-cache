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
  email: string;
  serverAdmin: boolean;
  organizations: Membership[];
}

/**
 * The body of `GET /api/session`. `provider` names the account people sign in with. When the server is
 * `inviteOnly`, an admin has to add people before they can.
 */
export type Session =
  | { accounts: false }
  | { accounts: true; provider: string; inviteOnly: boolean; viewer: Viewer | null };

/** Someone in an organization. */
export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Whether they have ever signed in. An admin can add someone before they do. */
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
  v.object({ kind: v.literal('person-added'), subject, role: v.picklist(ROLES) }),
  v.object({ kind: v.literal('person-role-changed'), subject, role: v.picklist(ROLES) }),
  v.object({ kind: v.literal('person-removed'), subject }),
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
    email: string;
    organizations: string[];
    serverAdmin: boolean;
    blocked: boolean;
  }[];
  signIn: {
    provider: string;
    issuer: string;
    /** The domains whose addresses can sign in, or `null` when only people an admin has added can. */
    domains: string[] | null;
    admins: string[];
  };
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
  /** Artifacts the team had stored at the latest storage snapshot. */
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
