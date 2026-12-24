import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';

export interface Identity {
  sub: string;
  email: string;
  name?: string;
  email_verified?: boolean | string;
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

const signToken = (claims: object) => {
  const content = `${encode({ alg: 'RS256', kid: 'test', typ: 'JWT' })}.${encode(claims)}`;
  return `${content}.${sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')}`;
};

/**
 * An OpenID Connect provider that signs everyone in as `identity` without asking. It checks PKCE and signs
 * its ID tokens, as Okta, Entra ID and Google do. The server must authenticate with HTTP Basic, the one method
 * that OAuth requires every provider to support.
 */
export const startIdentityProvider = async (port = 0) => {
  const state: { identity: Identity } = { identity: { sub: '0', email: '' } };
  const codes = new Map<
    string,
    { nonce: string | null; challenge: string | null; who: Identity }
  >();
  let issuer = '';

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', issuer);
    const json = (body: object, status = 200) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    switch (url.pathname) {
      case '/.well-known/openid-configuration': {
        json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/jwks`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
        });
        return;
      }
      case '/jwks': {
        const key = publicKey.export({ format: 'jwk' });
        json({ keys: [Object.assign(key, { kid: 'test', alg: 'RS256', use: 'sig' })] });
        return;
      }
      case '/authorize': {
        const code = crypto.randomUUID();
        codes.set(code, {
          nonce: url.searchParams.get('nonce'),
          challenge: url.searchParams.get('code_challenge'),
          who: state.identity,
        });
        const back = new URL(url.searchParams.get('redirect_uri') ?? '');
        back.searchParams.set('code', code);
        back.searchParams.set('state', url.searchParams.get('state') ?? '');
        response.writeHead(302, { location: back.href }).end();
        return;
      }
      case '/token': {
        const answer = async () => {
          const form = new URLSearchParams(await text(request));
          const grant = codes.get(form.get('code') ?? '');
          const proof = createHash('sha256')
            .update(form.get('code_verifier') ?? '')
            .digest('base64url');
          if (!request.headers.authorization?.startsWith('Basic ')) {
            json({ error: 'invalid_client' }, 401);
            return;
          }
          if (!grant || proof !== grant.challenge) {
            json({ error: 'invalid_grant' }, 400);
            return;
          }
          const now = Math.floor(Date.now() / 1000);
          json({
            access_token: 'provider-access-token',
            token_type: 'Bearer',
            expires_in: 3600,
            id_token: signToken({
              iss: issuer,
              aud: 'cache',
              iat: now,
              exp: now + 300,
              nonce: grant.nonce ?? undefined,
              ...grant.who,
            }),
          });
        };
        void answer();
        return;
      }
      default: {
        json({}, 404);
      }
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(port, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The identity provider has no port');
  }
  issuer = `http://127.0.0.1:${address.port}`;

  return {
    issuer,
    signsInAs: (identity: Identity) => {
      state.identity = identity;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
};
