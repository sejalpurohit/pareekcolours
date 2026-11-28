import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SettingsView, Inbox } from '@shared/api-types';
const mocks = vi.hoisted(() => ({getSettings: vi.fn(), updateSettings: vi.fn(), getNotifications: vi.fn(), markNotificationsSeen: vi.fn()}));
vi.mock('@frontend/api-client/settings', () => ({getSettings: mocks.getSettings, updateSettings: mocks.updateSettings}));
vi.mock('@frontend/api-client/notifications', () => ({getNotifications: mocks.getNotifications, markNotificationsSeen: mocks.markNotificationsSeen}));
vi.mock('@frontend/pwa/enablePush', () => ({supportsPush: () => false, currentPushSubscription: async () => null, enablePush: vi.fn(), disablePush: vi.fn()}));
import SettingsScreen from '@frontend/screens/admin/SettingsScreen';
import NotificationsScreen from '@frontend/screens/admin/NotificationsScreen';
const settings: SettingsView = {whatsappMode: 'free_only', adminWhatsappNumber: '+919876543210', adminOptedIn: true, lastAdminHiAt: null, windowOpenUntil: null, waitingCount: 2, freeMessagesThisMonth: 12, lastFailure: null};
function renderScreen(node: React.ReactNode) { const client = new QueryClient({defaultOptions: {queries: {retry: false}, mutations: {retry: false}}}); return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>); }
beforeEach(() => { vi.clearAllMocks(); mocks.getSettings.mockResolvedValue(settings); mocks.updateSettings.mockImplementation(async input => ({...settings, ...input})); mocks.markNotificationsSeen.mockResolvedValue(undefined); });
test('paid mode clearly warns and is saved only after an explicit save', async () => {
  const user = userEvent.setup(); renderScreen(<SettingsScreen/>);
  const paid = await screen.findByRole('radio', {name: /Always \(paid\)/});
  expect(screen.getByRole('radio', {name: /Free only/})).toBeChecked();
  await user.click(paid);
  expect(screen.getByText('Paid messages are enabled in this mode.')).toBeVisible(); expect(mocks.updateSettings).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', {name: /Save settings/}));
  await waitFor(() => expect(mocks.updateSettings).toHaveBeenCalledWith({whatsappMode: 'always', adminWhatsappNumber: '+919876543210', adminOptedIn: true}));
});
test('changing the WhatsApp number requires renewed opt-in', async () => {
  const user = userEvent.setup(); renderScreen(<SettingsScreen/>);
  const input = await screen.findByLabelText('Admin WhatsApp number');
  await user.clear(input); await user.type(input, '9876543211');
  expect(screen.getByRole('checkbox', {name: 'Admin agreed to receive WhatsApp alerts'})).not.toBeChecked();
  await user.click(screen.getByRole('button', {name: /Save settings/}));
  await waitFor(() => expect(mocks.updateSettings).toHaveBeenCalledWith(expect.objectContaining({adminOptedIn: false})));
});
test('opening notifications marks them read and links to the order', async () => {
  const inbox: Inbox = {unreadCount: 1, items: [{type: 'new_order', orderId: 'ORD-7K3F9Q', actor: {fullName: 'Ramesh Patel', role: 'dealer'}, at: '2026-11-13T04:45:00Z', unread: true}]};
  mocks.getNotifications.mockResolvedValue(inbox); renderScreen(<NotificationsScreen/>);
  expect(await screen.findByRole('link', {name: /New order ORD-7K3F9Q from Ramesh Patel/})).toHaveAttribute('href', '/admin/orders/ORD-7K3F9Q');
  await waitFor(() => expect(mocks.markNotificationsSeen).toHaveBeenCalled());
});
