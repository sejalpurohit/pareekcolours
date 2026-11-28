import { createHmac } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
vi.mock('@backend/config/env', () => ({getEnv: () => ({META_APP_SECRET: 'test-secret', WHATSAPP_VERIFY_TOKEN: 'verify'})}));
vi.mock('@backend/notifications/whatsapp/webhook', () => ({handleWebhookEvent: vi.fn()}));
import { handleWebhookEvent } from '@backend/notifications/whatsapp/webhook';
import { POST, GET } from '../../../src/app/api/whatsapp/webhook/route';
afterEach(() => { vi.clearAllMocks(); vi.restoreAllMocks(); });
function signedRequest(body = '{"entry":[]}') {
  const signature = 'sha256=' + createHmac('sha256', 'test-secret').update(body).digest('hex');
  return new Request('https://example.com/api/whatsapp/webhook', {method: 'POST', headers: {'x-hub-signature-256': signature}, body});
}
test('unsigned or incorrectly signed payloads cannot process a webhook', async () => {
  const response = await POST(new Request('https://example.com/api/whatsapp/webhook', {method: 'POST', body: '{"entry":[]}'}), {params: Promise.resolve({})});
  expect(response.status).toBe(401); expect(handleWebhookEvent).not.toHaveBeenCalled();
});
test('verified raw payload is acknowledged only after processing', async () => {
  let complete: (() => void) | undefined;
  vi.mocked(handleWebhookEvent).mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
  let responded = false;
  const pending = POST(signedRequest(), {params: Promise.resolve({})}).then(response => { responded = true; return response; });
  await vi.waitFor(() => expect(handleWebhookEvent).toHaveBeenCalledOnce());
  expect(responded).toBe(false); complete!();
  expect((await pending).status).toBe(200);
});
test('database processing failure returns a retryable error to Meta', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(handleWebhookEvent).mockRejectedValueOnce(new Error('database unavailable'));
  expect((await POST(signedRequest(), {params: Promise.resolve({})})).status).toBe(500);
});
test('challenge returns only for matching verification credentials', async () => {
  const response = await GET(new Request('https://example.com/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify&hub.challenge=abc'), {params: Promise.resolve({})});
  expect(response.status).toBe(200); expect(await response.text()).toBe('abc');
});
