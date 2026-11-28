import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';
import OrderDetailScreen from '@frontend/screens/dealer/OrderDetailScreen';
import { getOrder } from '@frontend/api-client/orders';
import type { OrderDetail } from '@shared/api-types';

vi.mock('@frontend/api-client/orders', () => ({ getOrder: vi.fn(), changeStatus: vi.fn() }));

const order: OrderDetail = {
  orderId: 'ORD-ABC234', createdAt: '2026-11-28T12:00:00Z', status: 'created', deliveryType: 'transport', transport: null,
  deliveryAddress: { line1: '12 Strand Road', line2: 'Near GPO', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' },
  remark: null, placedBy: { id: 'dealer', fullName: 'Test Dealer', role: 'dealer', details: null },
  statusChangedAt: null, statusChangedBy: null,
  items: [{ product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 1 }],
};
const clients: QueryClient[] = [];
function show(detail: OrderDetail, admin: boolean) {
  vi.mocked(getOrder).mockResolvedValue(detail);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><OrderDetailScreen orderId={detail.orderId} admin={admin} /></QueryClientProvider>);
}
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.clearAllMocks(); });

test.each([false, true])('saved final destination is visible to the order reader (admin: %s)', async admin => {
  show(order, admin);
  expect(await screen.findByText('Final destination')).toBeInTheDocument();
  expect(screen.getByText(/12 Strand Road/)).toHaveTextContent('12 Strand Road Near GPO Kolkata, West Bengal 700001 India');
  expect(screen.getByText('Transport', { exact: true })).toBeInTheDocument();
});

test('historical orders keep their details without a fabricated destination', async () => {
  show({ ...order, deliveryAddress: null }, false);
  expect(await screen.findByText('The details')).toBeInTheDocument();
  expect(screen.queryByText('Final destination')).not.toBeInTheDocument();
  expect(screen.queryByText(/12 Strand Road/)).not.toBeInTheDocument();
});


test.each([false, true])('the saved transport name appears without consulting the current directory (admin: %s)', async admin => {
  show({ ...order, transport: { id: '11111111-1111-4111-8111-111111111111', name: 'Original Roadways' } }, admin);
  expect(await screen.findByText('Transport company')).toBeInTheDocument();
  expect(screen.getByText('Original Roadways')).toBeInTheDocument();
  expect(screen.getByText(/12 Strand Road/)).toBeInTheDocument();
  expect(getOrder).toHaveBeenCalledWith(order.orderId);
});

test.each(['transport', 'direct_delivery'] as const)('a legacy order without a transport does not invent one (delivery: %s)', async deliveryType => {
  show({ ...order, deliveryType, transport: null }, false);
  expect(await screen.findByText('The details')).toBeInTheDocument();
  expect(screen.queryByText('Transport company')).not.toBeInTheDocument();
  expect(screen.getByText(/12 Strand Road/)).toBeInTheDocument();
});
