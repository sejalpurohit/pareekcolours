import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { adminClient } from '@backend/db/adminClient';
import type { Database } from '@backend/db/database.types';
import type { Ctx } from '@backend/http/context';
import { login } from '@backend/auth/login';
import { createOrder } from '@backend/orders/orders.service';
import type { CatalogType, Role } from '@shared/types';
export const testDeliveryAddress = { line1: '12 Strand Road', line2: 'Near GPO', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' as const };
export const uniq = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;
export async function ctxFor(email: string, password = 'localpass123'): Promise<Ctx> {
  const db = createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const user = await login(db, { email, password });
  return { user, db };
}
export async function createTestUser(role: Role, opts: { details?: string } = {}) {
  const db = adminClient(); const email = `${uniq(role)}@example.com`; const password = 'localpass123';
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(error?.message ?? 'No user');
  const { error: profileError } = await db.from('users').insert({ id: data.user.id, email, full_name: `Test ${role}`, role, details: opts.details || null });
  if (profileError) throw profileError; return { id: data.user.id, email, password };
}
export async function addCatalog(type: CatalogType, name = uniq(type)) {
  const { data, error } = await adminClient().from('catalog').insert({ type, name }).select('id,name').single();
  if (error) throw error; return data!;
}
export async function addTestTransport() {
  const { data, error } = await adminClient().from('transports').insert({ name: uniq('Transport') }).select('id,name').single();
  if (error) throw error; return data!;
}
export async function makeOrder() {
  const user = await createTestUser('dealer'); const ctx = await ctxFor(user.email, user.password);
  const [p, s, size] = await Promise.all([addCatalog('product'), addCatalog('shade'), addCatalog('pack_size')]);
  const { error: configurationError } = await adminClient().from('catalog').update({ variants: [{ quality: null, shades: [s.name], packSizes: [size.name] }] }).eq('id', p.id);
  if (configurationError) throw configurationError;
  const transport = await addTestTransport();
  const order = await createOrder(ctx, { deliveryType: 'transport', transportId: transport.id, deliveryAddress: testDeliveryAddress, items: [{ product: p.name, shade: s.name, packSize: size.name, quantity: 2 }, { product: p.name, shade: s.name, packSize: size.name, quantity: 5 }] });
  return { ...order, ctx, transport };
}
export async function insertOrderAt(createdAtIso: string) {
  const order = await makeOrder(); const { error } = await adminClient().from('orders').update({ created_at: createdAtIso }).eq('order_id', order.orderId);
  if (error) throw error; return order.orderId;
}
