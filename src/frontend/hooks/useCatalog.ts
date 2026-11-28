'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { CatalogLists } from '@shared/api-types';
import { getCatalog } from '@frontend/api-client/catalog';

export function useCatalog() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['catalog'], queryFn: () => getCatalog() });
  const refresh = useCallback(async () => {
    await client.invalidateQueries({ queryKey: ['catalog'], refetchType: 'all' });
  }, [client]);
  const catalog: CatalogLists = query.data
    ? { ...query.data, qualities: query.data.qualities ?? [] }
    : { products: [], shades: [], packSizes: [], qualities: [] };
  return { catalog, loading: query.isPending, error: query.error?.message ?? '', refresh };
}
