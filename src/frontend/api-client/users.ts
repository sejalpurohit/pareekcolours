import { api } from './client';
import type { UserListItem } from '@shared/api-types';
import type { CreateUserInput, UpdateUserInput, UserStatusFilter } from '@shared/schemas/user';

export async function listUsers(role?: 'dealer' | 'salesman', search?: string, includeDeleted = false, status?: UserStatusFilter): Promise<UserListItem[]> {
  const query = new URLSearchParams();
  if (role) query.set('role', role);
  if (status) query.set('status', status);
  if (search) query.set('search', search);
  if (includeDeleted) query.set('includeDeleted', 'true');
  const result = await api<{ users: UserListItem[] }>(`/api/users?${query}`);
  return result.users;
}
export async function createUser(input: CreateUserInput): Promise<UserListItem> {
  const result = await api<{ user: UserListItem }>('/api/users', { method: 'POST', body: JSON.stringify(input) });
  return result.user;
}
export async function updateUser(id: string, input: UpdateUserInput): Promise<UserListItem> {
  const result = await api<{ user: UserListItem }>(`/api/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
  return result.user;
}
export function resetUserPassword(id: string, newPassword: string): Promise<void> {
  return api(`/api/users/${encodeURIComponent(id)}/reset-password`, { method: 'POST', body: JSON.stringify({ newPassword }) });
}
export function deleteUser(id: string): Promise<void> { return api(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
