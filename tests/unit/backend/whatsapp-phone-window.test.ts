import { describe, expect, test } from 'vitest';
import { normalizeIndianMobile, sameNumber } from '@backend/notifications/whatsapp/phone';
import { isWindowOpen, windowOpenUntil, WINDOW_MS } from '@backend/notifications/whatsapp/window';
describe('WhatsApp phone normalization', () => {
  test.each(['98765 43210', '+91-98765-43210', '919876543210', '09876543210', '+919876543210'])('normalizes %s', input => expect(normalizeIndianMobile(input)).toBe('+919876543210'));
  test.each(['12345', '+44 7700 900123', '04412345678', 'abc9876543210', '', '+91 12345 67890'])('rejects %s', input => expect(normalizeIndianMobile(input)).toBeNull());
  test('compares webhook numbers without accepting two invalid numbers', () => { expect(sameNumber('919876543210', '+919876543210')).toBe(true); expect(sameNumber('bad', 'bad')).toBe(false); });
});
test('window closes at exactly 23h50m and future events cannot open it', () => {
  const hi = new Date('2026-11-13T00:00:00Z');
  expect(isWindowOpen(hi, new Date(hi.getTime() + WINDOW_MS - 1))).toBe(true);
  expect(isWindowOpen(hi, new Date(hi.getTime() + WINDOW_MS))).toBe(false);
  expect(isWindowOpen(hi, new Date(hi.getTime() - 1))).toBe(false);
  expect(isWindowOpen(null, hi)).toBe(false);
  expect(windowOpenUntil(hi)?.toISOString()).toBe('2026-11-13T23:50:00.000Z');
});
