import { expect, test } from 'vitest';
import { newOrderText, combinedText } from '@backend/notifications/whatsapp/messages';

test('formats the exact new-order text', () => expect(newOrderText({orderId: 'ORD-7K3F9Q', placedByName: 'Ramesh Patel', placedByRole: 'dealer', productCount: 2, itemCount: 5}, 'https://x.app')).toBe('🆕 New order ORD-7K3F9Q\nFrom: Ramesh Patel (Dealer)\n2 products, 5 items\nView: https://x.app/admin/orders/ORD-7K3F9Q'));
test('combined text bounds the preview without hiding the total', () => { const ids = Array.from({length: 600}, (_, i) => `ORD-${i}`); const message = combinedText(ids, 'https://x.app'); expect(message).toContain('600 new orders'); expect(message).toContain('500 more'); expect(message.length).toBeLessThan(4096); });
