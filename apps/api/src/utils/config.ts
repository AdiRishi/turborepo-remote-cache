import type { S3FetchAdapterOptions } from 'files-sdk/s3-fetch';

import * as v from 'valibot';

import type { PlatformEnv } from './env';

const nonEmptyString = v.pipe(v.string(), v.nonEmpty());

const positiveInteger = v.pipe(
  v.union([v.number(), v.pipe(v.string(), v.digits(), v.transform(Number))]),
  v.integer(),
  v.minValue(1),
);

const booleanFlag = v.union([
  v.boolean(),
  v.pipe(
    v.picklist(['true', 'false']),
    v.transform((flag) => flag === 'true'),
  ),
]);

const OptionalTokens = v.pipe(
  v.object({
    TURBO_TOKEN: v.optional(nonEmptyString),
    TURBO_READ_TOKEN: v.optional(nonEmptyString),
    CLEANUP_TOKEN: v.optional(nonEmptyString),
  }),
  v.check(
    ({ TURBO_TOKEN, TURBO_READ_TOKEN }) =>
      TURBO_READ_TOKEN === undefined || TURBO_TOKEN !== TURBO_READ_TOKEN,
    'TURBO_READ_TOKEN must differ from TURBO_TOKEN, which can also write',
  ),
  v.check(
    ({ TURBO_TOKEN, TURBO_READ_TOKEN, CLEANUP_TOKEN }) =>
      CLEANUP_TOKEN === undefined || ![TURBO_TOKEN, TURBO_READ_TOKEN].includes(CLEANUP_TOKEN),
    'CLEANUP_TOKEN must differ from TURBO_TOKEN and TURBO_READ_TOKEN, which open the cache',
  ),
);

const RequiredTokens = v.intersect([v.object({ TURBO_TOKEN: nonEmptyString }), OptionalTokens]);

const commaSeparated = v.pipe(
  v.string(),
  v.transform((list) =>
    list
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item !== ''),
  ),
  v.minLength(1, 'Expected at least one value'),
);

// `cache.example.com:8443` is a valid URL too, whose scheme is `cache.example.com`.
const webAddress = v.pipe(
  v.string(),
  v.url(),
  v.regex(/^https?:/iu, 'Expected an address that starts with https:// or http://'),
);

const HostedSettings = v.object({
  AUTH_SECRET: v.pipe(v.string(), v.minLength(32)),
  SERVER_URL: webAddress,
});

const CompanySettings = v.pipe(
  v.object({
    ...HostedSettings.entries,
    OIDC_ISSUER: webAddress,
    OIDC_CLIENT_ID: nonEmptyString,
    OIDC_CLIENT_SECRET: nonEmptyString,
    OIDC_NAME: v.optional(nonEmptyString, 'your company account'),
    ADMIN_EMAILS: commaSeparated,
    ALLOWED_EMAIL_DOMAINS: v.optional(commaSeparated),
  }),
  v.transform((config) => ({
    kind: 'company' as const,
    issuer: config.OIDC_ISSUER.replace(/\/+$/u, ''),
    clientId: config.OIDC_CLIENT_ID,
    clientSecret: config.OIDC_CLIENT_SECRET,
    providerName: config.OIDC_NAME,
    secret: config.AUTH_SECRET,
    origin: new URL(config.SERVER_URL).origin,
    adminEmails: config.ADMIN_EMAILS,
    allowedDomains: config.ALLOWED_EMAIL_DOMAINS,
  })),
);

const PersonalSettings = v.pipe(
  v.object({
    ...HostedSettings.entries,
    PERSONAL_SIGN_IN: v.pipe(commaSeparated, v.array(v.picklist(['github', 'passkey']))),
    GITHUB_CLIENT_ID: v.optional(nonEmptyString),
    GITHUB_CLIENT_SECRET: v.optional(nonEmptyString),
    // Whoever knows it can become a server admin, and nothing limits how often someone may guess.
    SETUP_CODE: v.optional(v.pipe(v.string(), v.trim(), v.minLength(16), v.maxLength(200))),
  }),
  v.rawTransform(({ dataset: { value: config }, addIssue, NEVER }) => {
    const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret } = config;
    const usesGitHub = config.PERSONAL_SIGN_IN.includes('github');
    if (usesGitHub && (clientId === undefined || clientSecret === undefined)) {
      addIssue({
        message: 'PERSONAL_SIGN_IN with github needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET',
      });
      return NEVER;
    }
    const { protocol, hostname, origin } = new URL(config.SERVER_URL);
    const passkeys = config.PERSONAL_SIGN_IN.includes('passkey');
    if (passkeys && protocol !== 'https:' && hostname !== 'localhost') {
      addIssue({
        message:
          'PERSONAL_SIGN_IN with passkey needs an https:// SERVER_URL, or browsers refuse passkeys',
      });
      return NEVER;
    }
    return {
      kind: 'personal' as const,
      github: usesGitHub && clientId && clientSecret ? { clientId, clientSecret } : undefined,
      passkeys,
      setupCode: config.SETUP_CODE,
      secret: config.AUTH_SECRET,
      origin,
    };
  }),
);

/** People sign in through their company's provider, which decides who still works there. */
export type CompanyConfig = v.InferOutput<typeof CompanySettings>;

/** People sign in with GitHub or a passkey, and join with an invitation link. */
export type PersonalConfig = v.InferOutput<typeof PersonalSettings>;

export type AccountsConfig = CompanyConfig | PersonalConfig;

const ExpirationConfig = v.object({
  BUCKET_OBJECT_EXPIRATION_HOURS: v.optional(positiveInteger, 720),
});

const S3Config = v.pipe(
  v.object({
    S3_BUCKET: nonEmptyString,
    S3_ENDPOINT: v.pipe(v.string(), v.url()),
    S3_REGION: v.optional(nonEmptyString),
    S3_ACCESS_KEY_ID: v.optional(nonEmptyString),
    S3_SECRET_ACCESS_KEY: v.optional(nonEmptyString),
    S3_SESSION_TOKEN: v.optional(nonEmptyString),
    S3_FORCE_PATH_STYLE: v.optional(booleanFlag),
  }),
  v.transform((config): S3FetchAdapterOptions => ({
    bucket: config.S3_BUCKET,
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    accessKeyId: config.S3_ACCESS_KEY_ID,
    secretAccessKey: config.S3_SECRET_ACCESS_KEY,
    sessionToken: config.S3_SESSION_TOKEN,
    forcePathStyle: config.S3_FORCE_PATH_STYLE,
  })),
);

export const configError = (message: string) =>
  new Error(`Invalid server configuration: ${message}`);

const parseConfig = <TSchema extends v.GenericSchema>(
  schema: TSchema,
  env: PlatformEnv,
): v.InferOutput<TSchema> => {
  const result = v.safeParse(schema, env);
  if (!result.success) {
    throw configError(v.summarize(result.issues));
  }
  return result.output;
};

export const readTokens = (env: PlatformEnv) => parseConfig(RequiredTokens, env);

/** The tokens of a server with accounts, which can do without any once people have keys. */
export const readOptionalTokens = (env: PlatformEnv) => parseConfig(OptionalTokens, env);

export type ServerTokens = v.InferOutput<typeof OptionalTokens>;

/** The settings for accounts, or `undefined` when the server only uses tokens. */
export const readAccountsConfig = (env: PlatformEnv): AccountsConfig | undefined => {
  if (env.PERSONAL_SIGN_IN === undefined) {
    return env.OIDC_ISSUER === undefined ? undefined : parseConfig(CompanySettings, env);
  }
  if (env.OIDC_ISSUER !== undefined) {
    // Someone who leaves the company would keep their passkey or GitHub account.
    throw configError('use OIDC_ISSUER or PERSONAL_SIGN_IN, not both');
  }
  return parseConfig(PersonalSettings, env);
};

export const readExpirationHours = (env: PlatformEnv) =>
  parseConfig(ExpirationConfig, env).BUCKET_OBJECT_EXPIRATION_HOURS;

export const readS3Options = (env: PlatformEnv) =>
  env.S3_BUCKET === undefined ? undefined : parseConfig(S3Config, env);
