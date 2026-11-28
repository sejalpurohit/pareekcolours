import type { CatalogType, DeliveryAddress, DeliveryType, OrderItem, OrderStatus, ProductVariant, Role, WhatsAppMode, WhatsAppStatus } from './types';

export interface Me {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  details: string | null;
}

export interface CatalogItem {
  id: string;
  name: string;
  deletedAt: string | null;
  type?: CatalogType;
  sortOrder?: number;
  createdAt?: string;
  variants?: ProductVariant[] | null;
}
export interface CatalogLists { products: CatalogItem[]; shades: CatalogItem[]; packSizes: CatalogItem[]; qualities: CatalogItem[] }
export interface OrderPerson { id: string; fullName: string; role: Role; details?: string | null; deletedAt?: string | null }
export interface OrderListItem {
  orderId: string;
  createdAt: string;
  status: OrderStatus;
  placedBy: OrderPerson;
  firstProduct: string;
  productCount: number;
  itemCount: number;
}
export interface OrderListPage { orders: OrderListItem[]; page: number; pageSize: number; total: number }
export interface OrderDetail {
  orderId: string;
  createdAt: string;
  status: OrderStatus;
  deliveryType: DeliveryType;
  deliveryAddress: DeliveryAddress | null;
  transport: TransportChoice | null;
  remark: string | null;
  placedBy: OrderPerson;
  statusChangedAt: string | null;
  statusChangedBy: { id: string; fullName: string } | null;
  items: OrderItem[];
  whatsapp?: { status: WhatsAppStatus; error: string | null };
}
export interface OrderSummary { total: number; thisMonth: number; counts: Record<OrderStatus, number> }
export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: 'dealer' | 'salesman';
  details: string | null;
  companyName: string | null;
  gstNumber: string | null;
  mobileNumber: string | null;
  address: DeliveryAddress | null;
  employeeCode: string | null;
  joiningDate: string | null;
  assignedDealerIds: string[];
  isActive: boolean;
  orderCount: number;
  createdAt: string;
  deletedAt?: string | null;
}
export interface InboxItem {
  type: 'new_order' | 'status_changed';
  orderId: string;
  actor: { fullName: string; role: Role };
  status?: OrderStatus;
  at: string;
  unread: boolean;
}
export interface Inbox { unreadCount: number; items: InboxItem[] }
export interface SettingsView {
  whatsappMode: WhatsAppMode;
  adminWhatsappNumber: string | null;
  adminOptedIn: boolean;
  lastAdminHiAt: string | null;
  windowOpenUntil: string | null;
  waitingCount: number;
  freeMessagesThisMonth: number;
  lastFailure: { orderId: string; error: string; at: string } | null;
}


export interface ProductionOrder {
  orderId: string;
  createdAt: string;
  status: OrderStatus;
  placedBy: { id: string; fullName: string; role: Role };
  packs: number;
}
export interface ProductionRow {
  product: string;
  quality: string | null;
  shade: string | null;
  packSize: string;
  packs: number;
  orderCount: number;
  accountCount: number;
  orders: ProductionOrder[];
}
export interface ProductionData {
  summary: { orderCount: number; productCount: number; totalPacks: number; groupCount: number; accountCount: number };
  rows: ProductionRow[];
}

export interface TransportListItem {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  deletedAt: string | null;
}

export interface TransportChoice { id: string; name: string }
