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

const TokenConfig = v.pipe(
  v.object({ TURBO_TOKEN: nonEmptyString, TURBO_READ_TOKEN: v.optional(nonEmptyString) }),
  v.check(
    ({ TURBO_TOKEN, TURBO_READ_TOKEN }) => TURBO_TOKEN !== TURBO_READ_TOKEN,
    'TURBO_READ_TOKEN must differ from TURBO_TOKEN, which can also write',
  ),
);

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

const AccountsSettings = v.pipe(
  v.object({
    OIDC_ISSUER: webAddress,
    OIDC_CLIENT_ID: nonEmptyString,
    OIDC_CLIENT_SECRET: nonEmptyString,
    OIDC_NAME: v.optional(nonEmptyString, 'your company account'),
    AUTH_SECRET: v.pipe(v.string(), v.minLength(32)),
    SERVER_URL: webAddress,
    ADMIN_EMAILS: commaSeparated,
    ALLOWED_EMAIL_DOMAINS: v.optional(commaSeparated),
  }),
  v.transform((config) => ({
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

export type AccountsConfig = v.InferOutput<typeof AccountsSettings>;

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

export const readTokens = (env: PlatformEnv) => parseConfig(TokenConfig, env);

/** The settings for accounts, or `undefined` when the server only uses tokens. */
export const readAccountsConfig = (env: PlatformEnv): AccountsConfig | undefined =>
  env.OIDC_ISSUER === undefined ? undefined : parseConfig(AccountsSettings, env);

export const readExpirationHours = (env: PlatformEnv) =>
  parseConfig(ExpirationConfig, env).BUCKET_OBJECT_EXPIRATION_HOURS;

export const readS3Options = (env: PlatformEnv) =>
  env.S3_BUCKET === undefined ? undefined : parseConfig(S3Config, env);
