import { api } from './client';
import type { CatalogItem, CatalogLists } from '@shared/api-types';
import type { CatalogType, ProductVariant } from '@shared/types';

export function getCatalog(all = false): Promise<CatalogLists> { return api(`/api/catalog${all ? '?all=true' : ''}`); }
export async function addCatalogItem(input: { type: CatalogType; name: string; variants?: ProductVariant[] | null }): Promise<CatalogItem> {
  const result = await api<{ item: CatalogItem }>('/api/catalog', { method: 'POST', body: JSON.stringify(input) });
  return result.item;
}
export async function updateCatalogItem(id: string, input: { name?: string; variants?: ProductVariant[] | null }): Promise<CatalogItem> {
  const result = await api<{ item: CatalogItem }>(`/api/catalog/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
  return result.item;
}
export function deleteCatalogItem(id: string): Promise<void> { return api(`/api/catalog/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
