import { api } from './client';
import type { TransportChoice, TransportListItem } from '@shared/api-types';
import type { CreateTransportInput, UpdateTransportInput, TransportListQuery } from '@shared/schemas/transport';

export async function listTransports(filters: Partial<TransportListQuery> = {}): Promise<TransportListItem[]> {
  const query = new URLSearchParams();
  if (filters.search) query.set('search', filters.search);
  if (filters.status) query.set('status', filters.status);
  const result = await api<{ transports: TransportListItem[] }>(`/api/transports${query.size ? `?${query}` : ''}`);
  return result.transports;
}
export async function createTransport(input: CreateTransportInput): Promise<TransportListItem> {
  const result = await api<{ transport: TransportListItem }>('/api/transports', { method: 'POST', body: JSON.stringify(input) });
  return result.transport;
}
export async function updateTransport(id: string, input: UpdateTransportInput): Promise<TransportListItem> {
  const result = await api<{ transport: TransportListItem }>(`/api/transports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
  return result.transport;
}
export function deleteTransport(id: string): Promise<void> {
  return api(`/api/transports/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listTransportOptions(): Promise<TransportChoice[]> {
  const result = await api<{ transports: TransportChoice[] }>('/api/transports/options');
  return result.transports;
}
