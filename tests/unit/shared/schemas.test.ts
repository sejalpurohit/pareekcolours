import { describe, expect, it } from 'vitest';
import { deliveryAddressSchema, newOrderSchema, orderListQuerySchema } from '@shared/schemas/order';
import { catalogItemSchema, updateCatalogItemSchema } from '@shared/schemas/catalog';
import { createUserSchema, updateUserSchema } from '@shared/schemas/user';
import { changePasswordSchema } from '@shared/schemas/auth';

const deliveryAddress = { line1: '12 Strand Road', line2: 'Near GPO', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' as const };
const transportId = '40000000-0000-4000-8000-000000000001';
const line = { product: 'Interior Emulsion', shade: 'Ivory White', packSize: '4 L', quantity: 10 };
describe('shared input rules', () => {
  it('accepts a complete order', () => {
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [line] }).success).toBe(true);
  });
  it.each([0, -1, 1.5, 100001, '10', null])('rejects invalid quantity %s', quantity => {
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [{ ...line, quantity }] }).success).toBe(false);
  });
  it('requires delivery, at least one line and named catalogue items', () => {
    expect(newOrderSchema.safeParse({ deliveryAddress, items: [line] }).success).toBe(false);
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [] }).success).toBe(false);
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [{ ...line, shade: ' ' }] }).success).toBe(false);
  });
  it('enforces the line and remark limits', () => {
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, remark: 'x'.repeat(1000), items: Array(200).fill({ ...line, quantity: 100000 }) }).success).toBe(true);
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: Array(201).fill(line) }).success).toBe(false);
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, remark: 'x'.repeat(1001), items: [line] }).success).toBe(false);
  });
  it('strips spoofed server-owned fields', () => {
    const parsed = newOrderSchema.parse({ deliveryType: 'transport', transportId, deliveryAddress, items: [line], placedBy: 'x', status: 'completed', orderId: 'ORD-AAAAAA' });
    expect(parsed).not.toHaveProperty('placedBy');
    expect(parsed).not.toHaveProperty('status');
    expect(parsed).not.toHaveProperty('orderId');
  });
  it('allows orders without an address but validates and trims a supplied Indian address', () => {
    expect(newOrderSchema.parse({ deliveryType: 'transport', transportId, items: [line] }).deliveryAddress).toBeNull();
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress: {}, items: [line] }).success).toBe(false);
    expect(deliveryAddressSchema.parse({ ...deliveryAddress, line1: '  12 Strand Road  ', line2: undefined, country: undefined })).toEqual({ ...deliveryAddress, line2: '' });
    for (const change of [{ line1: ' ' }, { city: ' ' }, { pincode: '012345' }, { pincode: '70001' }, { state: 'California' }, { country: 'US' }, { line1: 'x'.repeat(201) }, { line2: 'x'.repeat(201) }, { city: 'x'.repeat(101) }]) {
      expect(deliveryAddressSchema.safeParse({ ...deliveryAddress, ...change }).success).toBe(false);
    }
  });
  it('normalises catalogue names without changing case', () => {
    expect(catalogItemSchema.parse({ type: 'shade', name: '  Ivory   White ' }).name).toBe('Ivory White');
  });
  it('accepts quality master names without product configurations', () => {
    expect(catalogItemSchema.parse({ type: 'quality', name: '  Premium   Grade ' })).toEqual({ type: 'quality', name: 'Premium Grade' });
    expect(catalogItemSchema.safeParse({ type: 'quality', name: ' ' }).success).toBe(false);
    expect(catalogItemSchema.safeParse({ type: 'quality', name: 'Premium', variants: [{ quality: null, shades: [], packSizes: ['20 L'] }] }).success).toBe(false);
  });
  it('accepts omitted quality and shade while leaving applicability to product validation', () => {
    const parsed = newOrderSchema.parse({ deliveryType: 'transport', transportId, deliveryAddress, items: [{ product: 'PARCON IWC+', packSize: '10Kgs', quantity: 1 }] });
    expect(parsed.items[0]).toMatchObject({ shade: null });
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [{ ...line, shade: null, quality: null }] }).success).toBe(true);
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [{ ...line, quality: ' ' }] }).success).toBe(false);
    expect(newOrderSchema.safeParse({ deliveryType: 'transport', transportId, deliveryAddress, items: [{ ...line, quality: 'x'.repeat(101) }] }).success).toBe(false);
  });
  it('accepts all four product configurations and normalises option labels', () => {
    for (const [quality, shades] of [[null, []], [null, ['Ivory']], ['Premium', []], ['Premium', ['Ivory']]] as const) {
      const parsed = catalogItemSchema.parse({ type: 'product', name: ' Custom  Finish ', variants: [{ quality, shades: [...shades], packSizes: [' 20ltr   Drum & Paste ', '20ltr Drum & Paste'] }] });
      expect(parsed.name).toBe('Custom Finish');
      expect(parsed.variants?.[0]).toEqual({ quality, shades: [...shades], packSizes: ['20ltr Drum & Paste'] });
    }
    expect(catalogItemSchema.parse({ type: 'product', name: 'Legacy finish' })).not.toHaveProperty('variants');
    expect(catalogItemSchema.parse({ type: 'product', name: 'Legacy finish', variants: null }).variants).toBeNull();
  });
  it('normalizes old quality groups into independent product lists', () => {
    const parsed = catalogItemSchema.parse({ type: 'product', name: 'Paint', variants: [
      { quality: 'Premium', shades: ['White', 'Ivory'], packSizes: ['1 L'] },
      { quality: 'BQ', shades: ['Ivory', 'Blue'], packSizes: ['4 L', '1 L'] },
    ] });
    expect(parsed.variants).toEqual([
      { quality: 'Premium', shades: ['White', 'Ivory', 'Blue'], packSizes: ['1 L', '4 L'] },
      { quality: 'BQ', shades: ['White', 'Ivory', 'Blue'], packSizes: ['1 L', '4 L'] },
    ]);
  });
  it.each(['shades', 'packSizes'] as const)('rejects a combined product %s list above 500 without truncating', field => {
    const variants = ['Premium', 'BQ'].map((quality, index) => ({
      quality, shades: [], packSizes: ['1 L'],
      [field]: Array.from({ length: index === 0 ? 300 : 201 }, (_, choice) => `Choice ${index * 300 + choice}`),
    }));
    expect(catalogItemSchema.safeParse({ type: 'product', name: 'Paint', variants }).success).toBe(false);
  });
  it('rejects incomplete or ambiguous product configurations', () => {
    const product = { type: 'product', name: 'Custom Finish' };
    expect(catalogItemSchema.safeParse({ ...product, variants: [] }).success).toBe(false);
    expect(catalogItemSchema.safeParse({ ...product, variants: [{ quality: null, shades: [], packSizes: [] }] }).success).toBe(false);
    expect(catalogItemSchema.safeParse({ ...product, variants: [{ quality: null, shades: [], packSizes: ['20 L'] }, { quality: 'Premium', shades: [], packSizes: ['20 L'] }] }).success).toBe(false);
    expect(catalogItemSchema.safeParse({ ...product, variants: [{ quality: 'Premium', shades: [], packSizes: ['20 L'] }, { quality: 'premium', shades: [], packSizes: ['20 L'] }] }).success).toBe(false);
    expect(catalogItemSchema.safeParse({ ...product, variants: [{ quality: null, shades: ['x'.repeat(101)], packSizes: ['20 L'] }] }).success).toBe(false);
  });
  it('only accepts meaningful catalogue updates and configured product options', () => {
    expect(updateCatalogItemSchema.safeParse({}).success).toBe(false);
    expect(updateCatalogItemSchema.parse({ name: ' Custom  Finish ' }).name).toBe('Custom Finish');
    expect(updateCatalogItemSchema.safeParse({ variants: [{ quality: null, shades: [], packSizes: ['20 L'] }] }).success).toBe(true);
    expect(catalogItemSchema.safeParse({ type: 'shade', name: 'Ivory', variants: [{ quality: null, shades: [], packSizes: ['20 L'] }] }).success).toBe(false);
  });
  it('creates only dealer or salesman accounts, normalises email, bounds details', () => {
    const value = { fullName: ' Ramesh Patel ', email: 'RAMESH@EXAMPLE.COM', role: 'dealer', password: 'password1' };
    expect(createUserSchema.parse(value).email).toBe('ramesh@example.com');
    expect(createUserSchema.safeParse({ ...value, role: 'admin' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...value, details: 'x'.repeat(201) }).success).toBe(false);
    expect(updateUserSchema.parse({ role: 'admin', fullName: 'Ramesh' })).not.toHaveProperty('role');
  });
  it('requires a different new password', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'password1', newPassword: 'password1' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: 'password1', newPassword: 'password2' }).success).toBe(true);
  });
  it('defaults pagination and limits large requests', () => {
    expect(orderListQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20 });
    expect(orderListQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(orderListQuerySchema.safeParse({ pageSize: 201 }).success).toBe(false);
  });
});
