'use client';
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getNotifications, markNotificationsSeen } from '@frontend/api-client/notifications';
export function useNotifications() {
  const client = useQueryClient();
  const query = useQuery({queryKey: ['notifications'], queryFn: getNotifications, refetchInterval: 60_000, refetchIntervalInBackground: false});
  const markAllSeen = useCallback(async () => {
    await markNotificationsSeen();
    await client.invalidateQueries({queryKey: ['notifications']});
  }, [client]);
  return {inbox: query.data, loading: query.isPending, error: query.error, refresh: query.refetch, markAllSeen};
}
