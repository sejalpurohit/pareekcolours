export type Role = 'admin' | 'dealer' | 'salesman';
export type OrderStatus = 'created' | 'confirmed' | 'in_production' | 'in_transit' | 'delivered' | 'completed' | 'cancelled';
export type DeliveryType = 'direct_delivery' | 'transport';
export type CatalogType = 'product' | 'shade' | 'pack_size' | 'quality';
export type WhatsAppMode = 'off' | 'free_only' | 'always';
export type WhatsAppStatus = 'not_sent' | 'waiting' | 'sent' | 'failed';

export interface DeliveryAddress {
  line1: string;
  line2: string;
  pincode: string;
  city: string;
  state: string;
  country: 'IN';
}

/** Compatibility JSON: every quality shares the same product-level shade and pack lists. */
export interface ProductVariant {
  quality: string | null;
  shades: string[];
  packSizes: string[];
}

export interface OrderItem {
  product: string;
  quality?: string | null;
  shade: string | null;
  packSize: string;
  quantity: number;
}
