import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useReloadAccounts } from '@/lib/accounts';
import { StatsDeniedError, statsQuery } from '@/lib/stats';

import type { StatsRange } from '../../contract';

import { useRefreshFailureToast } from './use-refresh-failure-toast';

/** The stats in a range, refreshed every minute. Someone who may no longer see them leaves the page. */
export function useStats(range: StatsRange, organization: string | undefined) {
  const { data, error, isRefetchError, errorUpdatedAt, refetch } = useSuspenseQuery({
    ...statsQuery(range, organization),
    retry: (failures, reason) => !(reason instanceof StatsDeniedError) && failures < 3,
  });
  useRefreshFailureToast({ failed: isRefetchError, failedAt: errorUpdatedAt, retry: refetch });
  const denied = error instanceof StatsDeniedError;
  const reloadAccounts = useReloadAccounts();
  useEffect(() => {
    if (denied) {
      void reloadAccounts();
    }
  }, [denied, errorUpdatedAt, reloadAccounts]);
  return data;
}
