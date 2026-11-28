import { createHmac } from 'node:crypto';
import { expect, test } from 'vitest';
import { verifySignature, verifyChallenge } from '@backend/notifications/whatsapp/signature';
test('validates exact raw bytes with constant-time digest comparison', () => {
  const body = '{"a":1}'; const signature = 'sha256=' + createHmac('sha256', 'secret').update(body).digest('hex');
  expect(verifySignature(body, signature, 'secret')).toBe(true);
  expect(verifySignature(body + ' ', signature, 'secret')).toBe(false);
  expect(verifySignature(body, signature, 'other')).toBe(false);
  expect(verifySignature(body, 'sha256=xyz', 'secret')).toBe(false);
  expect(verifySignature(body, null, 'secret')).toBe(false);
  expect(verifySignature(body, signature, '')).toBe(false);
});
test('webhook challenge requires both subscribe mode and a nonempty matching token', () => {
  expect(verifyChallenge(new URLSearchParams('hub.mode=subscribe&hub.verify_token=token&hub.challenge=123'), 'token')).toBe('123');
  expect(verifyChallenge(new URLSearchParams('hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123'), 'token')).toBeNull();
  expect(verifyChallenge(new URLSearchParams('hub.mode=subscribe&hub.verify_token=&hub.challenge=123'), '')).toBeNull();
});
