import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';

import {
  sendSignal,
  startAuthentication,
  startRegistration,
  WebAuthnError,
} from '@simplewebauthn/browser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import * as v from 'valibot';

import { toast } from '@/components/ui/toast';

import type { Passkey } from '../../contract';

import { postJson, RefusedError, useChange, useReloadAccounts } from './accounts';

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

/** Signs in with a passkey this device has. Someone an admin invited back brings a ticket. */
const signInWithPasskey = async ({ ticket }: { ticket?: string; next?: string }) => {
  const optionsJSON = v.parse(
    SignInOptions,
    await (await postJson('/api/auth/passkey/sign-in-options', {})).json(),
  );
  const response = await startAuthentication({ optionsJSON });
  await postJson('/api/auth/passkey/sign-in', { response, ticket });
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

/** Opens the dashboard for someone who just got in, or the page they came for. */
const useEnter = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async (next = '/') => {
    await queryClient.invalidateQueries({ queryKey: ['accounts'] });
    await navigate({ href: next });
  };
};

export const usePasskeySignIn = () => {
  const enter = useEnter();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: signInWithPasskey,
    onSuccess: (_result, { next }) => enter(next),
    onError: async (error, { next }) => {
      // The passkey is fine, but its person isn't welcome. The sign-in page explains each reason.
      if (
        error instanceof RefusedError &&
        (error.code === 'blocked' || error.code === 'not_invited')
      ) {
        await navigate({ to: '/sign-in', search: { error: error.code, next } });
        return;
      }
      showProblem("That passkey didn't work")(error);
    },
  });
};

export const usePasskeyCreation = () => {
  const enter = useEnter();
  const reloadAccounts = useReloadAccounts();
  return useMutation({
    mutationFn: createPasskey,
    onSuccess: (_result, joining) => (joining ? enter() : reloadAccounts()),
    onError: showProblem("The passkey wasn't created"),
  });
};

/** Removes one of the viewer's passkeys, then asks their password manager to delete its copy. */
export const usePasskeyRemoval = () => {
  const change = useChange();
  return async ({ id, credentialId }: Passkey) => {
    try {
      await change.mutateAsync({
        method: 'DELETE',
        path: `/api/passkeys/${encodeURIComponent(id)}`,
        done: 'Passkey removed',
      });
      await sendSignal({
        signalName: 'unknownCredential',
        rpID: window.location.hostname,
        credentialID: credentialId,
      });
    } catch {
      // `useChange` shows a refusal. Not every browser has `signalUnknownCredential`, so the dialog
      // tells people to check.
    }
  };
};
