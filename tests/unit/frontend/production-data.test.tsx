import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { ProductionData } from '@shared/api-types';

const mocks = vi.hoisted(() => ({ query: '', replace: vi.fn(), api: vi.fn(), getProductionData: vi.fn(), exportProductionData: vi.fn() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.query), useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('@frontend/api-client/client', () => ({ api: mocks.api }));
vi.mock('@frontend/api-client/production', () => ({ getProductionData: mocks.getProductionData, exportProductionData: mocks.exportProductionData }));
import ProductionDataScreen from '@frontend/screens/admin/ProductionDataScreen';

const order = { orderId: 'ORD-7K3F9Q', createdAt: '2026-11-28T04:45:00Z', status: 'confirmed' as const, placedBy: { id: 'dealer-1', fullName: 'Ramesh Patel', role: 'dealer' as const }, packs: 8 };
const data: ProductionData = {
  summary: { totalPacks: 13, orderCount: 1, groupCount: 2, productCount: 1, accountCount: 1 },
  rows: [
    { product: 'Aluminum Paint', quality: 'Premium', shade: null, packSize: '1 L', packs: 8, orderCount: 1, accountCount: 1, orders: [order] },
    { product: 'Aluminum Paint', quality: 'Premium', shade: 'White', packSize: '4 L', packs: 5, orderCount: 1, accountCount: 1, orders: [{ ...order, packs: 5 }] },
  ],
};
const clients: QueryClient[] = [];
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
beforeEach(() => {
  vi.resetAllMocks(); mocks.query = '';
  mocks.api.mockResolvedValue({ products: ['Aluminum Paint', 'NC THINNER'], qualities: [null, 'Premium', 'Standard'] });
  mocks.getProductionData.mockResolvedValue(data);
  mocks.exportProductionData.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });

function show(query = '') {
  mocks.query = query;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); clients.push(client);
  return render(<QueryClientProvider client={client}><ProductionDataScreen /></QueryClientProvider>);
}
async function ready(query = '') { show(query); await screen.findByRole('table'); }
function nextUrl() { return new URL(mocks.replace.mock.calls.at(-1)![0], 'http://localhost:3000'); }
function requestFilters() { return Object.fromEntries(new URLSearchParams(mocks.getProductionData.mock.calls[0][0])); }

test('uses pending production scope and backend distinct totals without summing group order counts', async () => {
  await ready();
  expect(requestFilters()).toEqual({ status: 'pending' });
  expect(screen.getByRole('combobox', { name: 'Order status' })).toHaveValue('pending');
  expect(screen.getByRole('combobox', { name: 'Quality' })).toBeDisabled();
  const totals = screen.getByRole('region', { name: 'Production totals' });
  expect(within(totals).getByText('Matching orders').parentElement).toHaveTextContent('Matching orders1');
  expect(within(totals).getByText('Production lines').parentElement).toHaveTextContent('Production lines2');
  expect(within(totals).getByText('Packs ordered').parentElement).toHaveTextContent('Packs ordered13');
  expect(screen.getByText(/Pending production includes Created, Confirmed and In production/)).toBeInTheDocument();
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
});

test('quality options depend on the product and changing product clears its prior quality', async () => {
  const filters = { product: 'Aluminum Paint', quality: 'Premium', status: 'confirmed', search: 'Ramesh', from: '2026-11-01' };
  await ready(new URLSearchParams(filters).toString());
  expect(mocks.api).toHaveBeenCalledWith('/api/orders/products?product=Aluminum+Paint');
  expect(screen.getByRole('option', { name: 'Standard' })).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Product' }), 'NC THINNER');
  expect(nextUrl().pathname).toBe('/admin/production');
  expect(Object.fromEntries(nextUrl().searchParams)).toEqual({ product: 'NC THINNER', status: 'confirmed', search: 'Ramesh', from: '2026-11-01' });
});

test('named and null-quality selections replace one another without dropping other filters', async () => {
  await ready('product=Aluminum+Paint&noQuality=true&status=all');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Quality' }), 'quality:Premium');
  expect(Object.fromEntries(nextUrl().searchParams)).toEqual({ product: 'Aluminum Paint', status: 'all', quality: 'Premium' });
  cleanup();
  await ready('product=Aluminum+Paint&quality=Premium&status=all');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Quality' }), 'no-quality');
  expect(Object.fromEntries(nextUrl().searchParams)).toEqual({ product: 'Aluminum Paint', status: 'all', noQuality: 'true' });
});

test('retains rapid quality and status changes before updated search params arrive', async () => {
  await ready('product=Aluminum+Paint&from=2026-11-01');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Quality' }), 'quality:Premium');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Order status' }), 'all');
  expect(mocks.query).toBe('product=Aluminum+Paint&from=2026-11-01');
  expect(Object.fromEntries(nextUrl().searchParams)).toEqual({ product: 'Aluminum Paint', from: '2026-11-01', quality: 'Premium', status: 'all' });
});

test('exports the current valid product, quality, status, search and date filters', async () => {
  const filters = { product: 'Aluminum Paint', quality: 'Premium', status: 'in_production', search: 'Ramesh', from: '2026-11-01', to: '2026-11-28' };
  await ready(new URLSearchParams(filters).toString());
  await userEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
  await waitFor(() => expect(mocks.exportProductionData).toHaveBeenCalledOnce());
  expect(Object.fromEntries(new URLSearchParams(mocks.exportProductionData.mock.calls[0][0]))).toEqual(filters);
  expect(requestFilters()).toEqual(filters);
});

test.each(['from=2026-11-28&to=2026-11-01', 'noQuality=false'])('invalid filters show validation and prevent data or export requests: %s', async query => {
  show(query);
  await screen.findByRole('alert');
  expect(mocks.getProductionData).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled();
  expect(screen.queryByRole('region', { name: 'Production totals' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
});

test('keeps export disabled while the current report is loading', async () => {
  mocks.getProductionData.mockReturnValue(new Promise(() => {}));
  show('product=Aluminum+Paint');
  expect(await screen.findByText('Loading production data…')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled();
});

test('refreshes a fresh cached report on return and disables export until it completes', async () => {
  mocks.getProductionData.mockReturnValue(new Promise(() => {}));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 15000, gcTime: 0 } } });
  clients.push(client);
  client.setQueryData(['production-data', 'status=pending'], data);
  render(<QueryClientProvider client={client}><ProductionDataScreen /></QueryClientProvider>);
  await waitFor(() => expect(mocks.getProductionData).toHaveBeenCalledOnce());
  expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled();
});

test('details shows the contributing order with its own pack quantity and a read-only order link', async () => {
  await ready();
  await userEvent.click(screen.getByRole('button', { name: 'View orders for Aluminum Paint, Premium, 1 L' }));
  const dialog = screen.getByRole('dialog', { name: 'Production details' });
  expect(within(dialog).getByRole('link', { name: order.orderId })).toHaveAttribute('href', '/admin/orders/ORD-7K3F9Q');
  expect(within(dialog).getByText('Ramesh Patel')).toBeInTheDocument();
  expect(within(dialog).getByText('8 packs')).toBeInTheDocument();
  expect(within(dialog).getByText('Confirmed')).toBeInTheDocument();
  expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole('button', { name: /^Close$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('empty filtered results can clear all filters back to pending production', async () => {
  mocks.getProductionData.mockResolvedValue({ summary: { totalPacks: 0, orderCount: 0, groupCount: 0, productCount: 0, accountCount: 0 }, rows: [] });
  show('product=NC+THINNER&noQuality=true&status=delivered');
  await screen.findByRole('heading', { name: 'No matching production data' });
  await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
  expect(mocks.replace).toHaveBeenCalledWith('/admin/production', { scroll: false });
});
