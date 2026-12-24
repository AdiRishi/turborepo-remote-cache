import type { KeyObject } from 'node:crypto';

import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest();

const text = (value: string) => {
  const bytes = Buffer.from(value);
  return Buffer.concat([Buffer.from([0x60 + bytes.length]), bytes]);
};

/**
 * A password manager that keeps passkeys and signs with them, as the WebAuthn standard describes. It doesn't
 * attest to what it is, which browsers don't pass on either.
 */
export const openAuthenticator = (origin: string, { checksPerson = true } = {}) => {
  const passkeys = new Map<string, KeyObject>();
  const rpHash = sha256(new URL(origin).hostname);
  const flags = checksPerson ? 0x05 : 0x01;
  const clientData = (type: string, challenge: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));

  const create = ({ challenge }: { challenge: string }) => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const { x = '', y = '' } = publicKey.export({ format: 'jwk' });
    const id = randomBytes(16);
    // The public key, as a COSE map: an elliptic curve key for ES256 on P-256.
    const key = Buffer.concat([
      Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
      Buffer.from(x, 'base64url'),
      Buffer.from([0x22, 0x58, 0x20]),
      Buffer.from(y, 'base64url'),
    ]);
    const authData = Buffer.concat([
      rpHash,
      Buffer.from([0x40 + flags, 0, 0, 0, 0]),
      Buffer.alloc(16),
      Buffer.from([0, id.length]),
      id,
      key,
    ]);
    const attestation = Buffer.concat([
      Buffer.from([0xa3]),
      text('fmt'),
      text('none'),
      text('attStmt'),
      Buffer.from([0xa0]),
      text('authData'),
      Buffer.from([0x58, authData.length]),
      authData,
    ]);
    passkeys.set(id.toString('base64url'), privateKey);
    return {
      id: id.toString('base64url'),
      rawId: id.toString('base64url'),
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: clientData('webauthn.create', challenge).toString('base64url'),
        attestationObject: attestation.toString('base64url'),
        transports: ['internal'],
      },
    };
  };

  /** Signs with the passkey it made last. */
  const get = ({ challenge }: { challenge: string }) => {
    const [id = '', privateKey] = [...passkeys].at(-1) ?? [];
    if (!privateKey) {
      throw new Error('This authenticator has no passkey');
    }
    const authData = Buffer.concat([rpHash, Buffer.from([flags, 0, 0, 0, 0])]);
    const client = clientData('webauthn.get', challenge);
    const signature = sign('sha256', Buffer.concat([authData, sha256(client)]), privateKey);
    return {
      id,
      rawId: id,
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: client.toString('base64url'),
        authenticatorData: authData.toString('base64url'),
        signature: signature.toString('base64url'),
      },
    };
  };

  return { create, get };
};
