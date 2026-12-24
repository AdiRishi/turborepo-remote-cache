import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';

import { startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import * as v from 'valibot';

import { toast } from '@/components/ui/toast';

import { postJson, RefusedError, useReloadAccounts } from './accounts';

const hasChallenge = (input: unknown) => v.is(v.looseObject({ challenge: v.string() }), input);
const SignInOptions = v.custom<PublicKeyCredentialRequestOptionsJSON>(hasChallenge);
const CreationOptions = v.custom<PublicKeyCredentialCreationOptionsJSON>(hasChallenge);

/** Someone who closes the browser's prompt changed their mind, so nothing needs saying. */
const isCancelled = (error: Error) =>
  error.name === 'NotAllowedError' ||
  (error instanceof WebAuthnError && error.code === 'ERROR_CEREMONY_ABORTED');

const showProblem = (title: string) => (error: Error) => {
  if (!isCancelled(error)) {
    toast.error(title, { description: error.message });
  }
};

/** Signs in with a passkey this device has. */
const signInWithPasskey = async () => {
  const optionsJSON = v.parse(
    SignInOptions,
    await (await postJson('/api/auth/passkey/sign-in-options', {})).json(),
  );
  const response = await startAuthentication({ optionsJSON });
  await postJson('/api/auth/passkey/sign-in', { response });
};

/** Creates a passkey for someone who joins with a ticket, or another one for whoever is signed in. */
const createPasskey = async (joining: { ticket: string; name: string } | undefined) => {
  const optionsJSON = v.parse(
    CreationOptions,
    await (await postJson('/api/auth/passkey/register-options', joining ?? {})).json(),
  );
  const response = await startRegistration({ optionsJSON });
  await postJson('/api/auth/passkey/register', { response });
};

export const usePasskeySignIn = () => {
  const reloadAccounts = useReloadAccounts();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: signInWithPasskey,
    onSuccess: reloadAccounts,
    onError: async (error) => {
      // The passkey is fine, but its person isn't welcome. The sign-in page explains each reason.
      if (
        error instanceof RefusedError &&
        (error.code === 'blocked' || error.code === 'not_invited')
      ) {
        await navigate({ to: '/sign-in', search: { error: error.code } });
        return;
      }
      showProblem("That passkey didn't work")(error);
    },
  });
};

export const usePasskeyCreation = () => {
  const queryClient = useQueryClient();
  const reloadAccounts = useReloadAccounts();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: createPasskey,
    onSuccess: async (_result, joining) => {
      if (!joining) {
        await reloadAccounts();
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['accounts'] });
      await navigate({ to: '/' });
    },
    onError: showProblem("The passkey wasn't created"),
  });
};
