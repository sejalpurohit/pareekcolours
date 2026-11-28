import { api } from './client';
import type { OrderDetail, OrderListPage, OrderSummary } from '@shared/api-types';
import type { OrderStatus } from '@shared/types';
import type { NewOrderInput } from '@shared/schemas/order';
export const listOrders=(query:string)=>api<OrderListPage>(`/api/orders?${query}`);
export const getOrder=(id:string)=>api<OrderDetail>(`/api/orders/${encodeURIComponent(id)}`);
export const getOrderSummary=()=>api<OrderSummary>('/api/orders/summary');
export const createOrder=(input:NewOrderInput)=>api<{orderId:string;status:OrderStatus;createdAt:string}>('/api/orders',{method:'POST',body:JSON.stringify(input)});
export const changeStatus=(id:string,status:OrderStatus)=>api<{orderId:string;status:OrderStatus;statusChangedAt:string}>(`/api/orders/${encodeURIComponent(id)}/status`,{method:'PATCH',body:JSON.stringify({status})});
