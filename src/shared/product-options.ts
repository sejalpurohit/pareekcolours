import type { CatalogItem, CatalogLists } from './api-types';
import type { OrderItem, ProductVariant } from './types';

export interface ProductOptionLists {
  qualities: string[];
  shades: string[];
  packSizes: string[];
}

/** Read the product's independent lists, retaining every exact label in order. */
export function getProductOptionLists(variants: readonly ProductVariant[]): ProductOptionLists {
  return {
    qualities: [...new Set(variants.flatMap(variant => variant.quality === null ? [] : [variant.quality]))],
    shades: [...new Set(variants.flatMap(variant => variant.shades))],
    packSizes: [...new Set(variants.flatMap(variant => variant.packSizes))],
  };
}

/** Keep the existing JSON shape while sharing the product lists across qualities. */
export function productVariantsFromOptions(options: ProductOptionLists): ProductVariant[] {
  const shades = [...new Set(options.shades)];
  const packSizes = [...new Set(options.packSizes)];
  const qualities: (string | null)[] = options.qualities.length ? [...new Set(options.qualities)] : [null];
  return qualities.map(quality => ({ quality, shades: [...shades], packSizes: [...packSizes] }));
}

export function normalizeProductVariants(variants: readonly ProductVariant[]): ProductVariant[] {
  return productVariantsFromOptions(getProductOptionLists(variants));
}

function available(items: CatalogItem[]): CatalogItem[] {
  return items.filter(item => !item.deletedAt);
}

function configuredChoices(names: string[], directory: CatalogItem[]): CatalogItem[] {
  const active = available(directory);
  return names.flatMap(name => {
    const existing = active.find(item => item.name.toLowerCase() === name.toLowerCase());
    return existing ? [{ ...existing, name }] : [];
  });
}

/** The ordering catalogue contains only options explicitly assigned to ready products. */
export function getOrderingCatalog(catalog: CatalogLists): CatalogLists {
  const shades = available(catalog.shades);
  const packSizes = available(catalog.packSizes);
  const qualities = available(catalog.qualities ?? []);
  const shadeNames = new Set(shades.map(item => item.name.toLowerCase()));
  const packNames = new Set(packSizes.map(item => item.name.toLowerCase()));
  const qualityNames = new Set(qualities.map(item => item.name.toLowerCase()));
  const usedShades = new Set<string>();
  const usedPacks = new Set<string>();
  const usedQualities = new Set<string>();
  const products = available(catalog.products).flatMap(product => {
    if (product.variants == null) return [];
    const assigned = getProductOptionLists(product.variants);
    const assignedQualities = assigned.qualities.filter(name => qualityNames.has(name.toLowerCase()));
    const assignedShades = assigned.shades.filter(name => shadeNames.has(name.toLowerCase()));
    const assignedPacks = assigned.packSizes.filter(name => packNames.has(name.toLowerCase()));
    if ((assigned.qualities.length > 0 && !assignedQualities.length)
      || (assigned.shades.length > 0 && !assignedShades.length) || !assignedPacks.length) return [];
    assignedShades.forEach(name => usedShades.add(name.toLowerCase()));
    assignedPacks.forEach(name => usedPacks.add(name.toLowerCase()));
    assignedQualities.forEach(name => usedQualities.add(name.toLowerCase()));
    const variants = productVariantsFromOptions({ qualities: assignedQualities, shades: assignedShades, packSizes: assignedPacks });
    return [{ ...product, variants }];
  });
  return {
    products,
    shades: shades.filter(item => usedShades.has(item.name.toLowerCase())),
    packSizes: packSizes.filter(item => usedPacks.has(item.name.toLowerCase())),
    qualities: qualities.filter(item => usedQualities.has(item.name.toLowerCase())),
  };
}

export function getProductOptions(catalog: CatalogLists, productName: string, quality: string | null = null): { qualities: string[]; shades: CatalogItem[]; packSizes: CatalogItem[] } {
  const product = available(catalog.products).find(item => item.name === productName);
  if (!product) return { qualities: [], shades: [], packSizes: [] };
  if (product.variants == null) {
    return quality
      ? { qualities: [], shades: [], packSizes: [] }
      : { qualities: [], shades: available(catalog.shades), packSizes: available(catalog.packSizes) };
  }
  const assigned = getProductOptionLists(product.variants);
  const qualityNames = new Set(available(catalog.qualities ?? []).map(item => item.name.toLowerCase()));
  return {
    qualities: assigned.qualities.filter(name => qualityNames.has(name.toLowerCase())),
    shades: configuredChoices(assigned.shades, catalog.shades),
    packSizes: configuredChoices(assigned.packSizes, catalog.packSizes),
  };
}

export interface OrderItemIssue {
  field: 'product' | 'quality' | 'shade' | 'packSize' | 'quantity';
  message: string;
}

/** Return the first invalid selection with its field, without parsing display text. */
export function getOrderItemIssue(catalog: CatalogLists, item: OrderItem): OrderItemIssue | null {
  const product = available(catalog.products).find(candidate => candidate.name === item.product);
  if (!product) return { field: 'product', message: 'Choose an available product.' };
  const quality = item.quality ?? null;
  const assigned = product.variants == null ? null : getProductOptionLists(product.variants);
  const options = getProductOptions(catalog, item.product, quality);
  if (assigned?.qualities.length ? quality === null || !options.qualities.includes(quality) : quality !== null) {
    return { field: 'quality', message: 'Choose a quality available for this product.' };
  }
  const requiresShade = assigned === null || assigned.shades.length > 0;
  if (requiresShade ? !options.shades.some(shade => shade.name === item.shade) : item.shade != null) {
    return { field: 'shade', message: requiresShade ? 'Choose a shade available for this product.' : 'This product does not have a shade choice.' };
  }
  if (!options.packSizes.some(pack => pack.name === item.packSize)) return { field: 'packSize', message: 'Choose a pack size available for this product.' };
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100000) return { field: 'quantity', message: 'Enter a whole number of packs between 1 and 100000.' };
  return null;
}

/** Message-only adapter for callers that do not display per-field errors. */
export function getOrderItemError(catalog: CatalogLists, item: OrderItem): string | null {
  return getOrderItemIssue(catalog, item)?.message ?? null;
}
