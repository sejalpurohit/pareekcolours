import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { OrderListPage, OrderSummary, UserListItem } from '@shared/api-types';

const mocks = vi.hoisted(() => ({
  query: '',
  replace: vi.fn(),
  api: vi.fn(),
  apiDownload: vi.fn(),
  listOrders: vi.fn(),
  getOrderSummary: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mocks.query),
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock('@frontend/api-client/client', () => ({ api: mocks.api, apiDownload: mocks.apiDownload }));
vi.mock('@frontend/api-client/orders', () => ({ listOrders: mocks.listOrders, getOrderSummary: mocks.getOrderSummary }));

import AdminOrdersScreen from '@frontend/screens/admin/AdminOrdersScreen';

const clients: QueryClient[] = [];
const dealerId = '8d6f1622-bf8f-4bca-9df0-44ad68f29145';
const dealer: UserListItem = { id: dealerId, email: 'dealer@example.com', fullName: 'Ramesh', role: 'dealer', details: null, companyName: null, gstNumber: null, mobileNumber: null, address: null, employeeCode: null, joiningDate: null, isActive: true, assignedDealerIds: [], orderCount: 0, createdAt: '2026-11-28T04:00:00Z' };
const summary: OrderSummary = {
  total: 0,
  thisMonth: 0,
  counts: { created: 0, confirmed: 0, in_production: 0, in_transit: 0, delivered: 0, completed: 0, cancelled: 0 },
};
const emptyOrders: OrderListPage = { orders: [], page: 1, pageSize: 20, total: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.query = '';
  mocks.api.mockImplementation(async (url: string) => {
    if (url === '/api/users?all=true') return { users: [dealer] };
    throw new Error(`Unexpected API request: ${url}`);
  });
  mocks.listOrders.mockResolvedValue(emptyOrders);
  mocks.getOrderSummary.mockResolvedValue(summary);
  mocks.apiDownload.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
});

async function showOrders(query = '') {
  mocks.query = query;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><AdminOrdersScreen /></QueryClientProvider>);
  await screen.findByRole('option', { name: 'Ramesh' });
  await waitFor(() => expect(screen.queryByText('Loading orders…')).not.toBeInTheDocument());
  expect(mocks.listOrders).toHaveBeenCalled();
}

function replacedUrl() {
  const [url, options] = mocks.replace.mock.calls.at(-1)!;
  expect(options).toEqual({ scroll: false });
  return new URL(url, 'http://localhost:3000');
}

test('Orders retains its original search, account and status controls without production filters', async () => {
  await showOrders();
  expect(screen.getByRole('searchbox', { name: 'Search order ID or name' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Filter by salesman or dealer' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Filter by status' })).toBeInTheDocument();
  expect(screen.getAllByRole('combobox')).toHaveLength(2);
  expect(screen.queryByRole('combobox', { name: 'Filter by product' })).not.toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Filter by quality' })).not.toBeInTheDocument();
  expect(mocks.api.mock.calls.map(([url]) => url)).toEqual(['/api/users?all=true']);
});

test('stale production filters in an Orders URL do not alter the order query or full export', async () => {
  await showOrders(new URLSearchParams({ status: 'created', placedBy: dealerId, search: 'ORD-7K', product: 'Aluminum Paint', quality: 'Premium', noQuality: 'true' }).toString());
  expect(Object.fromEntries(new URLSearchParams(mocks.listOrders.mock.calls[0][0]))).toEqual({ status: 'created', placedBy: dealerId, search: 'ORD-7K', page: '1', pageSize: '20' });
  await userEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
  await waitFor(() => expect(mocks.apiDownload).toHaveBeenCalledExactlyOnceWith('/api/export'));
});

test('changing status preserves the existing account and search filters', async () => {
  await showOrders(new URLSearchParams({ placedBy: dealerId, search: 'Ramesh' }).toString());
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Filter by status' }), 'delivered');
  expect(replacedUrl().pathname).toBe('/admin/orders');
  expect(Object.fromEntries(replacedUrl().searchParams)).toEqual({ placedBy: dealerId, search: 'Ramesh', status: 'delivered' });
});

test('changing account preserves the existing status and search filters', async () => {
  await showOrders(new URLSearchParams({ status: 'confirmed', search: 'ORD-7K' }).toString());
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Filter by salesman or dealer' }), dealerId);
  expect(Object.fromEntries(replacedUrl().searchParams)).toEqual({ status: 'confirmed', search: 'ORD-7K', placedBy: dealerId });
});

test('the Orders Excel action remains a full export even when order-list filters are selected', async () => {
  await showOrders(new URLSearchParams({ status: 'in_production', placedBy: dealerId, search: 'Ramesh' }).toString());
  await userEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
  await waitFor(() => expect(mocks.apiDownload).toHaveBeenCalledExactlyOnceWith('/api/export'));
});

test('empty Orders retains its original unfiltered message and filtered clear action', async () => {
  await showOrders();
  expect(screen.getByRole('heading', { name: 'No orders yet' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  cleanup();
  await showOrders('status=delivered');
  expect(screen.getByRole('heading', { name: 'No matching orders' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(mocks.replace).toHaveBeenCalledExactlyOnceWith('/admin/orders');
});
