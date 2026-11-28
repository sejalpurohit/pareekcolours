import { describe, expect, it } from 'vitest';
import type { CatalogItem, CatalogLists } from '@shared/api-types';
import type { OrderItem, ProductVariant } from '@shared/types';
import { getOrderItemIssue, getOrderItemError, getOrderingCatalog, getProductOptionLists, getProductOptions, normalizeProductVariants, productVariantsFromOptions } from '@shared/product-options';
import sourceProducts from '../../../data/product-catalog.json';

const products: Array<{ id: string; name: string; variants: ProductVariant[] }> = sourceProducts;

function directory(names: string[], type: 'shade' | 'pack_size' | 'quality'): CatalogItem[] {
  const distinct = new Map<string, string>();
  names.forEach(name => { if (!distinct.has(name.toLowerCase())) distinct.set(name.toLowerCase(), name); });
  return [...distinct.values()].map((name, index) => ({ id: `${type}-${index}`, type, name, deletedAt: null }));
}

function sourceCatalog(): CatalogLists {
  const variants = products.flatMap(product => product.variants);
  return {
    products: products.map(product => ({ ...product, type: 'product', deletedAt: null })),
    shades: directory(variants.flatMap(variant => variant.shades), 'shade'),
    packSizes: directory(variants.flatMap(variant => variant.packSizes), 'pack_size'),
    qualities: directory(variants.flatMap(variant => variant.quality === null ? [] : [variant.quality]), 'quality'),
  };
}

const qualityOnly: OrderItem = { product: 'Aluminum Paint', quality: 'Aluminum Paint Premium', shade: null, packSize: '200ml x20pc box', quantity: 3 };
const shadeOnly: OrderItem = { product: 'PAREEKCEM PLUS', quality: null, shade: 'Super White', packSize: '25kg Bag', quantity: 3 };
const both: OrderItem = { product: 'BASE COAT PRIMER [BCP]', quality: 'COLOUR', shade: 'Aquamarine', packSize: '1ltr x6pc Box', quantity: 3 };
const neither: OrderItem = { product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 3 };

describe('workbook product choices', () => {
  it('preserves all source products and all four quality/shade configurations', () => {
    // Source: pareekproduct list.xlsx, Sheet1!A1:D669.
    expect(products).toHaveLength(50);
    expect(new Set(products.map(product => product.name)).size).toBe(50);
    expect(products.flatMap(product => product.variants)).toHaveLength(60);
    const counts = { qualityOnly: 0, shadeOnly: 0, both: 0, neither: 0 };
    for (const product of products) {
      const quality = product.variants.some(variant => variant.quality !== null);
      const shade = product.variants.some(variant => variant.shades.length > 0);
      if (quality && shade) counts.both += 1;
      else if (quality) counts.qualityOnly += 1;
      else if (shade) counts.shadeOnly += 1;
      else counts.neither += 1;
    }
    expect(counts).toEqual({ qualityOnly: 10, shadeOnly: 23, both: 1, neither: 16 });
    expect(new Set(products.flatMap(product => product.variants.flatMap(variant => variant.shades))).size).toBe(194);
    expect(new Set(products.flatMap(product => product.variants.flatMap(variant => variant.packSizes))).size).toBe(34);
  });

  it.each([
    ['NC THINNER', '200ltr Barrel'],
    ['TARPIN', '20ltr Drum'],
    ['Plaster Coat Gyp. Mix.', '40Kg Bag'],
  ])('treats the repeated worksheet quality for %s as no quality', (product, packSize) => {
    const catalog = sourceCatalog();
    const configured = catalog.products.find(item => item.name === product)!;
    expect(configured.variants).toEqual([{ quality: null, shades: [], packSizes: [packSize] }]);
    expect(getProductOptions(getOrderingCatalog(catalog), product)).toEqual({ qualities: [], shades: [], packSizes: [expect.objectContaining({ name: packSize })] });
    expect(getOrderItemError(catalog, { product, quality: null, shade: null, packSize, quantity: 1 })).toBeNull();
    expect(getOrderItemError(catalog, { product, quality: product, shade: null, packSize, quantity: 1 })).toMatch(/quality/i);
  });

  it('does not broaden Polycem shades or change compound packing descriptions', () => {
    const catalog = sourceCatalog();
    const polycem = getProductOptions(catalog, 'Polycem Gypmix');
    const pareekcem = getProductOptions(catalog, 'PAREEKCEM PLUS');
    expect(polycem.shades).toHaveLength(24);
    expect(polycem.shades.map(shade => shade.name)).not.toContain('SPL. Rose');
    expect(pareekcem.shades).toHaveLength(25);
    expect(pareekcem.shades.map(shade => shade.name)).toContain('SPL. Rose');
    const aluminum = getProductOptions(catalog, 'Aluminum Paint', 'Aluminum Paint Premium');
    expect(aluminum.qualities).toEqual(['Aluminum Paint Premium', 'Aluminum Paint BQ']);
    expect(aluminum.shades).toEqual([]);
    expect(aluminum.packSizes.map(pack => pack.name)).toContain('20ltr Drum & Paste');
  });

  it('requires only the quality and shade choices applicable to each product', () => {
    const catalog = sourceCatalog();
    for (const item of [qualityOnly, shadeOnly, both, neither]) expect(getOrderItemError(catalog, item), item.product).toBeNull();
    expect(getOrderItemError(catalog, { ...qualityOnly, quality: null })).toMatch(/quality/i);
    expect(getOrderItemError(catalog, { ...shadeOnly, shade: null })).toMatch(/shade/i);
    expect(getOrderItemError(catalog, { ...both, quality: null })).toMatch(/quality/i);
    expect(getOrderItemError(catalog, { ...both, shade: null })).toMatch(/shade/i);
    expect(getOrderItemError(catalog, { ...neither, quality: 'Premium' })).toMatch(/quality/i);
    expect(getOrderItemError(catalog, { ...neither, shade: 'Super White' })).toMatch(/shade/i);
  });

  it('allows every exact source quality/shade/packing combination', () => {
    const catalog = sourceCatalog();
    for (const product of products) {
      for (const variant of product.variants) {
        for (const shade of variant.shades.length ? variant.shades : [null]) {
          for (const packSize of variant.packSizes) {
            expect(getOrderItemError(catalog, { product: product.name, quality: variant.quality, shade, packSize, quantity: 1 }), `${product.name}/${variant.quality}/${shade}/${packSize}`).toBeNull();
          }
        }
      }
    }
  });

  it('shares BCP shade and pack choices across all its qualities', () => {
    const catalog = sourceCatalog();
    const options = getProductOptions(catalog, both.product);
    expect(options.shades).toHaveLength(15);
    expect(options.shades.map(shade => shade.name)).toContain('PRIMER');
    expect(options.shades.map(shade => shade.name)).toContain('Teracotta');
    expect(getProductOptions(catalog, both.product, 'PRIMER')).toEqual(options);
    expect(getProductOptions(catalog, both.product, 'COLOUR')).toEqual(options);
    expect(getOrderItemError(catalog, { ...both, quality: 'PRIMER' })).toBeNull();
    expect(getOrderItemError(catalog, { ...both, shade: 'PRIMER' })).toBeNull();
    expect(getOrderItemError(catalog, { ...both, quality: null })).toMatch(/quality/i);
    expect(getOrderItemError(catalog, { ...both, shade: 'Unknown shade' })).toMatch(/shade/i);
  });

  it('keeps exact product packing labels while sharing case-insensitive global identities', () => {
    const catalog = sourceCatalog();
    const lowerCasePack = getProductOptions(catalog, 'PAREEKCEM PLUS').packSizes.find(pack => pack.name === '25kg Bag')!;
    const upperCasePack = getProductOptions(catalog, 'Deco Wall White [ECO DWC Gyp.]').packSizes.find(pack => pack.name === '25Kg Bag')!;
    expect(lowerCasePack.id).toBe(upperCasePack.id);
    expect(lowerCasePack.name).toBe('25kg Bag');
    expect(upperCasePack.name).toBe('25Kg Bag');
    expect(getOrderItemError(catalog, { ...shadeOnly, packSize: '25Kg Bag' })).toMatch(/pack/i);
  });

  it('keeps existing global shade and packing removals effective for configured products', () => {
    const catalog = sourceCatalog();
    catalog.shades = catalog.shades.map(shade => shade.name === 'Aquamarine' ? { ...shade, deletedAt: '2026-11-28T12:00:00Z' } : shade);
    catalog.packSizes = catalog.packSizes.filter(pack => pack.name.toLowerCase() !== '25kg bag');
    expect(getProductOptions(catalog, both.product, 'COLOUR').shades.map(shade => shade.name)).not.toContain('Aquamarine');
    expect(getOrderItemError(catalog, both)).toMatch(/shade/i);
    expect(getProductOptions(catalog, 'Deco Wall White [ECO DWC Gyp.]').packSizes.map(pack => pack.name)).toEqual(['50Kg Bag']);
    expect(getOrderItemError(catalog, shadeOnly)).toMatch(/pack/i);
  });

  it.each(['deleted', 'removed'] as const)('hides a %s master quality and rejects its stale order choices', state => {
    const catalog = sourceCatalog();
    catalog.qualities = state === 'deleted'
      ? catalog.qualities.map(quality => quality.name === 'COLOUR' ? { ...quality, deletedAt: '2026-11-28T12:00:00Z' } : quality)
      : catalog.qualities.filter(quality => quality.name !== 'COLOUR');
    expect(getProductOptions(catalog, both.product).qualities).toEqual(['PRIMER']);
    expect(getProductOptions(catalog, both.product, 'COLOUR')).toEqual(getProductOptions(catalog, both.product, 'PRIMER'));
    expect(getOrderItemError(catalog, both)).toMatch(/quality/i);
    expect(getOrderItemError(catalog, { ...both, quality: 'PRIMER', shade: 'PRIMER' })).toBeNull();
  });

  it('uses case-insensitive master identity while keeping the product quality label', () => {
    const catalog = sourceCatalog();
    catalog.qualities = catalog.qualities.map(quality => ({ ...quality, name: quality.name.toLowerCase() }));
    expect(getProductOptions(catalog, both.product).qualities).toContain('COLOUR');
    expect(getOrderItemError(catalog, both)).toBeNull();
  });

  it('never exposes deleted products or choices from another product', () => {
    const catalog = sourceCatalog();
    catalog.products = catalog.products.map(product => product.name === neither.product ? { ...product, deletedAt: '2026-11-28T12:00:00Z' } : product);
    expect(getProductOptions(catalog, neither.product)).toEqual({ qualities: [], shades: [], packSizes: [] });
    expect(getOrderItemError(catalog, neither)).toMatch(/product/i);
    expect(getOrderItemError(catalog, { ...qualityOnly, quality: 'Premium' })).toMatch(/quality/i);
    expect(getOrderItemError(catalog, { ...shadeOnly, shade: 'Brilliant White' })).toMatch(/shade/i);
    expect(getOrderItemError(catalog, { ...shadeOnly, packSize: '10Kgs' })).toMatch(/pack/i);
  });
});

describe('legacy catalogue behavior', () => {
  it.each([undefined, null])('retains the shared shade and pack workflow for unconfigured products (%s)', variants => {
    const catalog: CatalogLists = {
      qualities: [],
      products: [{ id: 'legacy', name: 'Interior Emulsion', deletedAt: null, variants }],
      shades: [{ id: 'ivory', name: 'Ivory White', deletedAt: null }],
      packSizes: [{ id: 'four', name: '4 L', deletedAt: null }],
    };
    expect(getProductOptions(catalog, 'Interior Emulsion')).toEqual({ qualities: [], shades: catalog.shades, packSizes: catalog.packSizes });
    expect(getOrderItemError(catalog, { product: 'Interior Emulsion', shade: 'Ivory White', packSize: '4 L', quantity: 10 })).toBeNull();
    expect(getOrderItemError(catalog, { product: 'Interior Emulsion', shade: null, packSize: '4 L', quantity: 10 })).toMatch(/shade/i);
  });

  it('validates independent product options against the corresponding masters', () => {
    const variants: ProductVariant[] = [
      { quality: 'Premium', shades: ['Ivory'], packSizes: ['10 L'] },
      { quality: 'Standard', shades: [], packSizes: ['20 L'] },
    ];
    const catalog: CatalogLists = {
      qualities: directory(['Premium', 'Standard'], 'quality'),
      products: [{ id: 'custom', name: 'Custom product', deletedAt: null, variants }],
      shades: [{ id: 'ivory', name: 'Ivory', deletedAt: null }],
      packSizes: [{ id: 'ten', name: '10 L', deletedAt: null }, { id: 'twenty', name: '20 L', deletedAt: null }],
    };
    expect(getOrderItemError(catalog, { product: 'Custom product', quality: 'Premium', shade: 'Ivory', packSize: '10 L', quantity: 10 })).toBeNull();
    expect(getOrderItemError(catalog, { product: 'Custom product', quality: 'Standard', shade: null, packSize: '20 L', quantity: 10 })).toMatch(/shade/i);
    expect(getOrderItemError(catalog, { product: 'Custom product', quality: 'Standard', shade: 'Ivory', packSize: '20 L', quantity: 10 })).toBeNull();
    expect(getOrderItemError(catalog, { product: 'Custom product', quality: 'Premium', shade: 'Ivory', packSize: '20 L', quantity: 10 })).toBeNull();
    expect(getOrderItemError(catalog, { product: 'Custom product', quality: 'Premium', shade: 'Ivory', packSize: 'Unknown pack', quantity: 10 })).toMatch(/pack/i);
  });
});

describe('dealer and salesman ordering catalogue', () => {
  it('preserves every configured workbook combination without changing the admin catalogue', () => {
    const admin = sourceCatalog();
    const snapshot = structuredClone(admin);
    const ordering = getOrderingCatalog(admin);
    expect(ordering.products).toHaveLength(50);
    expect(ordering.products.flatMap(product => product.variants ?? [])).toHaveLength(60);
    expect(ordering.products.map(product => product.variants)).toEqual(admin.products.map(product => normalizeProductVariants(product.variants!)));
    expect(admin).toEqual(snapshot);
    expect(getOrderingCatalog(ordering)).toEqual(ordering);
  });

  it('returns only active configured products and the master values their usable variants actually select', () => {
    const admin: CatalogLists = {
      products: [
        { id: 'ready', name: 'Ready Paint', deletedAt: null, variants: [
          { quality: 'Premium', shades: ['Ivory', 'Blue'], packSizes: ['4 L'] },
          { quality: 'Standard', shades: ['Unavailable shade'], packSizes: ['20 L'] },
          { quality: 'Missing quality', shades: [], packSizes: ['20 L'] },
        ] },
        { id: 'shadeless', name: 'Shadeless product', deletedAt: null, variants: [{ quality: null, shades: [], packSizes: ['10 KG'] }] },
        { id: 'no-pack', name: 'No active packing', deletedAt: null, variants: [{ quality: null, shades: [], packSizes: ['Missing pack'] }] },
        { id: 'unconfigured', name: 'Awaiting configuration', deletedAt: null, variants: null },
        { id: 'deleted', name: 'Deleted product', deletedAt: '2026-11-28T12:00:00Z', variants: [{ quality: null, shades: [], packSizes: ['20 L'] }] },
      ],
      qualities: directory(['Premium', 'Standard', 'Unused quality'], 'quality'),
      shades: [
        ...directory(['Ivory', 'Unused shade'], 'shade'),
        { id: 'blue', type: 'shade', name: 'Blue', deletedAt: '2026-11-28T12:00:00Z' },
      ],
      packSizes: directory(['4 L', '20 L', '10 kg', 'Unused pack'], 'pack_size'),
    };
    const before = structuredClone(admin);
    const ordering = getOrderingCatalog(admin);
    expect(ordering.products.map(product => product.name)).toEqual(['Ready Paint', 'Shadeless product']);
    expect(ordering.products[0].variants).toEqual([
      { quality: 'Premium', shades: ['Ivory'], packSizes: ['4 L', '20 L'] },
      { quality: 'Standard', shades: ['Ivory'], packSizes: ['4 L', '20 L'] },
    ]);
    expect(ordering.products[1].variants).toEqual([{ quality: null, shades: [], packSizes: ['10 KG'] }]);
    expect(ordering.qualities.map(item => item.name)).toEqual(['Premium', 'Standard']);
    expect(ordering.shades.map(item => item.name)).toEqual(['Ivory']);
    expect(ordering.packSizes.map(item => item.name)).toEqual(['4 L', '20 L', '10 kg']);
    expect(getProductOptions(ordering, 'Shadeless product').packSizes[0].name).toBe('10 KG');
    expect(getOrderItemError(ordering, { product: 'Awaiting configuration', quality: null, shade: 'Ivory', packSize: '4 L', quantity: 1 })).toMatch(/product/i);
    expect(admin).toEqual(before);
  });

  it('does not reinterpret a deleted required shade as a shade-free product', () => {
    const admin: CatalogLists = {
      products: [{ id: 'p', name: 'Requires shade', deletedAt: null, variants: [{ quality: null, shades: ['Ivory'], packSizes: ['4 L'] }] }],
      qualities: [], shades: [], packSizes: directory(['4 L', 'Unused pack'], 'pack_size'),
    };
    expect(getOrderingCatalog(admin)).toEqual({ products: [], qualities: [], shades: [], packSizes: [] });
  });
});


describe('independent product option encoding', () => {
  it('unions exact labels in first-use order without changing the input', () => {
    const variants: ProductVariant[] = [
      { quality: 'Premium', shades: ['White', 'Ivory'], packSizes: ['1 L', '4 L'] },
      { quality: 'BQ', shades: ['Ivory', 'white', 'Blue'], packSizes: ['4 L', '20 L'] },
    ];
    const before = structuredClone(variants);
    const options = { qualities: ['Premium', 'BQ'], shades: ['White', 'Ivory', 'white', 'Blue'], packSizes: ['1 L', '4 L', '20 L'] };
    expect(getProductOptionLists(variants)).toEqual(options);
    const normalized = normalizeProductVariants(variants);
    expect(normalized).toEqual(options.qualities.map(quality => ({ quality, shades: options.shades, packSizes: options.packSizes })));
    expect(normalizeProductVariants(normalized)).toEqual(normalized);
    expect(variants).toEqual(before);
    normalized[0].shades.push('New shade');
    expect(normalized[1].shades).toEqual(options.shades);
    expect(variants).toEqual(before);
  });

  it('encodes optional qualities and shades once at the product level', () => {
    expect(productVariantsFromOptions({ qualities: [], shades: [], packSizes: ['1 L'] }))
      .toEqual([{ quality: null, shades: [], packSizes: ['1 L'] }]);
    expect(productVariantsFromOptions({ qualities: ['Premium', 'BQ'], shades: [], packSizes: ['1 L'] }))
      .toEqual([{ quality: 'Premium', shades: [], packSizes: ['1 L'] }, { quality: 'BQ', shades: [], packSizes: ['1 L'] }]);
  });

  it('does not turn deleted required qualities into an unqualified product', () => {
    const catalog: CatalogLists = {
      products: [{ id: 'p', name: 'Paint', deletedAt: null, variants: [{ quality: 'Premium', shades: [], packSizes: ['1 L'] }] }],
      qualities: [], shades: [], packSizes: directory(['1 L'], 'pack_size'),
    };
    expect(getOrderingCatalog(catalog).products).toEqual([]);
    expect(getOrderItemError(catalog, { product: 'Paint', quality: null, shade: null, packSize: '1 L', quantity: 1 })).toMatch(/quality/i);
  });
});


describe('order selection validation fields', () => {
  it.each([
    [{ product: 'Unknown', quality: null, shade: null, packSize: '', quantity: 0 }, 'product', 'Choose an available product.'],
    [{ ...both, quality: null, shade: null, packSize: '', quantity: 0 }, 'quality', 'Choose a quality available for this product.'],
    [{ ...both, shade: null, packSize: '', quantity: 0 }, 'shade', 'Choose a shade available for this product.'],
    [{ ...neither, shade: 'White' }, 'shade', 'This product does not have a shade choice.'],
    [{ ...neither, packSize: '', quantity: 0 }, 'packSize', 'Choose a pack size available for this product.'],
    [{ ...neither, quantity: 1.5 }, 'quantity', 'Enter a whole number of packs between 1 and 100000.'],
  ] as const)('identifies the first invalid field without inferring it from its message: %s', (item, field, message) => {
    const catalog = sourceCatalog();
    expect(getOrderItemIssue(catalog, item)).toEqual({ field, message });
    expect(getOrderItemError(catalog, item)).toBe(message);
  });

  it('accepts products with optional quality/shade and rejects stale removed choices at their fields', () => {
    const catalog = sourceCatalog();
    expect(getOrderItemIssue(catalog, neither)).toBeNull();
    catalog.qualities = catalog.qualities.filter(quality => quality.name !== 'COLOUR');
    expect(getOrderItemIssue(catalog, both)?.field).toBe('quality');
    catalog.products = catalog.products.filter(product => product.name !== neither.product);
    expect(getOrderItemIssue(catalog, neither)?.field).toBe('product');
  });
});
