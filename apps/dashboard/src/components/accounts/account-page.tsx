import type { ErrorComponentProps } from '@tanstack/react-router';

import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

import { PageError } from '@/components/states';

/** What an account page shows when its data doesn't load. */
export function AccountPageError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const queryErrorResetBoundary = useQueryErrorResetBoundary();
  // A retry re-runs the loader, whose query must not replay the cached error.
  useEffect(() => {
    queryErrorResetBoundary.reset();
  }, [queryErrorResetBoundary]);
  return (
    <PageError
      error={error}
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
}
