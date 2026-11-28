import { api, apiDownload } from './client';
import type { ProductionData } from '@shared/api-types';

export const getProductionData = (query: string) => api<ProductionData>(`/api/production${query ? `?${query}` : ''}`);
export const exportProductionData = (query: string) => apiDownload(`/api/production/export${query ? `?${query}` : ''}`);
