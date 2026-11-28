import { createClient } from '@supabase/supabase-js';
import { expect, test } from 'vitest';
import type { Database } from '@backend/db/database.types';
const anon = () => createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
test('anonymous clients cannot read any application table', async () => {
  const db = anon();
  for (const table of ['users', 'catalog', 'orders', 'order_items', 'settings'] as const) {
    const { data, error } = await db.from(table).select('*');
    expect(data).toBeNull(); expect(error?.code).toBe('42501');
  }
});
test('anonymous callers cannot create orders or invoke identity helpers', async () => {
  const db = anon();
  expect((await db.rpc('create_order', { p_delivery_type: 'transport', p_transport_id: null, p_delivery_address: { line1: '12 Strand Road', line2: 'Near GPO', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' as const }, p_remark: '', p_items: [] })).error?.code).toBe('42501');
  expect((await db.rpc('is_admin')).error?.code).toBe('42501');
});
test('public signup is disabled', async () => {
  const { error } = await anon().auth.signUp({ email: 'outsider@example.com', password: 'password123' });
  expect(error?.code).toBe('signup_disabled');
});
