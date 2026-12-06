import { useEffect } from 'react';

import { toast } from '@/components/ui/toast';

const REFRESH_TOAST = 'stats-refresh';

/** Keeps a toast up while background refreshes fail, over the last stats that loaded. */
export function useRefreshFailureToast({
  failed,
  failedAt,
  retry,
}: {
  failed: boolean;
  failedAt: number;
  retry: () => Promise<unknown>;
}) {
  useEffect(() => {
    if (!failed) {
      toast.dismiss(REFRESH_TOAST);
      return;
    }
    toast.error("The stats didn't refresh", {
      id: REFRESH_TOAST,
      description: 'This page shows the last stats that loaded, and tries again every minute.',
      duration: Number.POSITIVE_INFINITY,
      action: { label: 'Try again', onAction: retry, dismiss: false },
    });
  }, [failed, failedAt, retry]);

  useEffect(
    () => () => {
      toast.dismiss(REFRESH_TOAST);
    },
    [],
  );
}
