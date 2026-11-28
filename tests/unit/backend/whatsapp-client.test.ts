import { afterEach, expect, test, vi } from 'vitest';
import { createWhatsAppClient } from '@backend/notifications/whatsapp/client';

const configured = {
  WHATSAPP_DRY_RUN: false, WHATSAPP_PHONE_NUMBER_ID: '123', WHATSAPP_TOKEN: 'test-token',
  WHATSAPP_API_BASE_URL: 'https://graph.example.test/', WHATSAPP_API_VERSION: 'v99.1', WHATSAPP_TEMPLATE_LANGUAGE: 'hi',
};
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
test('dry run never calls Meta and returns a clearly local message ID', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); vi.spyOn(console, 'info').mockImplementation(() => {});
  const response = await createWhatsAppClient({...configured, WHATSAPP_DRY_RUN: true}).sendText('+919876543210', 'test');
  expect(response.messageId).toMatch(/^dry-/); expect(fetch).not.toHaveBeenCalled();
});
test('text requests use the configured API origin and version with the token and abort deadline', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({messages: [{id: 'wamid.test'}]})); vi.stubGlobal('fetch', fetch);
  const client = createWhatsAppClient(configured);
  await expect(client.sendText('+919876543210', 'hello')).resolves.toEqual({messageId: 'wamid.test'});
  expect(fetch.mock.calls[0][0]).toBe('https://graph.example.test/v99.1/123/messages');
  const options = fetch.mock.calls[0][1];
  expect(options.headers.Authorization).toBe('Bearer test-token'); expect(options.signal).toBeInstanceOf(AbortSignal);
  expect(JSON.parse(options.body)).toMatchObject({messaging_product: 'whatsapp', to: '919876543210', type: 'text', text: {body: 'hello'}});
});
test('template requests use the configured language and supplied approved template name', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({messages: [{id: 'wamid.template'}]})); vi.stubGlobal('fetch', fetch);
  await createWhatsAppClient(configured).sendTemplate('+919876543210', 'configured_order_alert', ['ORD-ABC123', 'Dealer', '/orders']);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({type: 'template', template: {
    name: 'configured_order_alert', language: {code: 'hi'}, components: [{type: 'body', parameters: [
      {type: 'text', text: 'ORD-ABC123'}, {type: 'text', text: 'Dealer'}, {type: 'text', text: '/orders'},
    ]}],
  }});
});
test('Meta errors preserve the useful provider code', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({error: {code: 131026, message: 'Message undeliverable'}}, {status: 400})); vi.stubGlobal('fetch', fetch);
  await expect(createWhatsAppClient(configured).sendText('+919876543210', 'hello')).rejects.toThrow('131026');
});
test.each([
  {WHATSAPP_PHONE_NUMBER_ID: '../other'}, {WHATSAPP_API_VERSION: '../other'},
  {WHATSAPP_API_BASE_URL: ''}, {WHATSAPP_API_BASE_URL: 'not a url'},
  {WHATSAPP_API_BASE_URL: 'http://graph.example.test'}, {WHATSAPP_API_BASE_URL: 'https://user:password@graph.example.test'},
  {WHATSAPP_API_BASE_URL: 'https://graph.example.test/unexpected-path'},
  {WHATSAPP_API_BASE_URL: 'https://graph.example.test?query=1'}, {WHATSAPP_API_BASE_URL: 'https://graph.example.test#fragment'},
  {WHATSAPP_TEMPLATE_LANGUAGE: '../other'},
])('invalid WhatsApp configuration cannot make a request: %j', async invalid => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  await expect(createWhatsAppClient({...configured, ...invalid}).sendText('+919876543210', 'hello')).rejects.toThrow('Invalid WhatsApp API configuration');
  expect(fetch).not.toHaveBeenCalled();
});
