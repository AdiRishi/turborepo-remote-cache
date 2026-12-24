import { getAuthenticatorName, passkey } from '@better-auth/passkey';
import { APIError } from 'better-auth/api';
import * as v from 'valibot';

import type { PersonalConfig } from '../utils/config';
import type { Database } from '../utils/stats';

import { createPasskeyPerson } from './people';
import { redeemTicket } from './tickets';

/** What our own route passes through the plugin while someone creates their first passkey. */
export const PasskeyContext = v.object({ ticket: v.string(), name: v.string() });

export const passkeySignIn = (config: PersonalConfig, db: Database) =>
  passkey({
    rpID: new URL(config.origin).hostname,
    rpName: 'Turborepo Remote Cache',
    origin: config.origin,
    // A passkey is the only proof of who someone is, so it must check for them and not only for the device.
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    registration: {
      requireSession: false,
      resolveUser: ({ context }) => {
        const { name } = v.parse(PasskeyContext, JSON.parse(context ?? 'null'));
        return { id: crypto.randomUUID(), name };
      },
      afterVerification: async ({ user, context, verification }) => {
        if (context) {
          const { ticket, name } = v.parse(PasskeyContext, JSON.parse(context));
          const person = { id: user.id, name };
          // First, so that a link two people opened together leaves nothing behind for the second.
          if (!(await redeemTicket(config, db, ticket, person))) {
            throw new APIError('NOT_FOUND', {
              code: 'used',
              message: 'Someone used this link first',
            });
          }
          await createPasskeyPerson(db, person);
        }
        const label = getAuthenticatorName(verification.registrationInfo?.aaguid);
        return label === undefined ? {} : { name: label };
      },
    },
  });
