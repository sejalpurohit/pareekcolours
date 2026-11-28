import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const environment = {
  APP_BASE_URL: 'http://localhost:3000', SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_PUBLISHABLE_KEY: 'pk', SUPABASE_SECRET_KEY: 'sk',
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'vp', VAPID_PRIVATE_KEY: 'vk', VAPID_SUBJECT: 'mailto:admin@example.com',
  WHATSAPP_API_BASE_URL: 'https://graph.example.test/', WHATSAPP_API_VERSION: 'v99.1',
  WHATSAPP_TEMPLATE_NAME: 'configured_order_alert', WHATSAPP_TEMPLATE_LANGUAGE: 'en_US',
};

describe('environment validation', () => {
  beforeEach(() => {
    vi.resetModules();
    for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value);
    vi.stubEnv('WHATSAPP_DRY_RUN', undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('lists missing names without revealing values', async () => {
    vi.stubEnv('SUPABASE_URL', ''); vi.stubEnv('SUPABASE_SECRET_KEY', '');
    const { getEnv } = await import('@backend/config/env');
    expect(() => getEnv()).toThrow(/SUPABASE_URL/); expect(() => getEnv()).toThrow(/SUPABASE_SECRET_KEY/);
  });
  it('defaults to dry run and requires live WhatsApp credentials when enabled', async () => {
    const { getEnv } = await import('@backend/config/env'); expect(getEnv().WHATSAPP_DRY_RUN).toBe(true);
    vi.resetModules(); vi.stubEnv('WHATSAPP_DRY_RUN', 'false'); vi.stubEnv('WHATSAPP_TOKEN', '');
    const live = await import('@backend/config/env'); expect(() => live.getEnv()).toThrow(/WHATSAPP_TOKEN/);
  });
  it('reads the API origin, version and approved template settings from the environment', async () => {
    const { getEnv } = await import('@backend/config/env');
    expect(getEnv()).toMatchObject({ ...environment, WHATSAPP_API_BASE_URL: 'https://graph.example.test' });
  });
  it.each(['WHATSAPP_API_BASE_URL', 'WHATSAPP_API_VERSION', 'WHATSAPP_TEMPLATE_NAME', 'WHATSAPP_TEMPLATE_LANGUAGE'])(
    'does not silently replace missing %s with a hardcoded value', async key => {
      vi.stubEnv(key, undefined);
      const { getEnv } = await import('@backend/config/env');
      expect(() => getEnv()).toThrow(key);
    },
  );
  it('rejects invalid connection settings without exposing their contents', async () => {
    vi.stubEnv('WHATSAPP_API_BASE_URL', 'https://private-user:private-password@graph.example.test');
    vi.stubEnv('WHATSAPP_API_VERSION', '../private-version');
    const { getEnv } = await import('@backend/config/env');
    let message = '';
    try { getEnv(); } catch (error) { message = (error as Error).message; }
    expect(message).toContain('WHATSAPP_API_BASE_URL'); expect(message).toContain('WHATSAPP_API_VERSION');
    expect(message).not.toContain('private-');
  });
});
