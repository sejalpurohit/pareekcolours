import type { OrderItem } from '@shared/types';

export interface OrderSelection {
  product: string;
  quality: string;
  shade: string;
  packSize: string;
  quantity: number;
}

export interface OrderLine extends OrderSelection {
  key: string;
}

export function newOrderSelection(product = ''): OrderSelection {
  return { product, quality: '', shade: '', packSize: '', quantity: 1 };
}

export function selectionFromLine(line: OrderLine): OrderSelection {
  const { product, quality, shade, packSize, quantity } = line;
  return { product, quality, shade, packSize, quantity };
}

export function orderItemFromSelection(selection: OrderSelection): OrderItem {
  const { product, quality, shade, packSize, quantity } = selection;
  return { product, quality: quality || null, shade: shade || null, packSize, quantity };
}

export function groupItemsByProduct<T extends { product: string }>(items: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  items.forEach(item => {
    const group = groups.get(item.product);
    if (group) group.push(item);
    else groups.set(item.product, [item]);
  });
  return groups;
}
