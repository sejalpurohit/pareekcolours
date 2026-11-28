import { z } from 'zod';
import { getProductOptionLists, normalizeProductVariants } from '../product-options';
export function normalizeName(value: string): string { return value.trim().replace(/\s+/g, ' '); }
const catalogName = z.string().transform(normalizeName).pipe(z.string().min(1, 'A name is required').max(100, 'Use at most 100 characters'));
const choices = z.array(catalogName).max(500, 'Use at most 500 choices').transform(values => [...new Set(values)]);
export const productVariantSchema = z.object({
  quality: catalogName.nullable().optional().transform(value => value ?? null),
  shades: choices.default([]),
  packSizes: choices.refine(values => values.length > 0, 'Add at least one pack size'),
});
export const productVariantsSchema = z.array(productVariantSchema).min(1, 'Add product options').max(100, 'Use at most 100 qualities').superRefine((variants, ctx) => {
  if (variants.length > 1 && variants.some(variant => variant.quality === null)) {
    ctx.addIssue({ code: 'custom', message: 'Choose named qualities or no quality for the product' });
  }
  const names = variants.map(variant => variant.quality?.toLowerCase() ?? '');
  if (new Set(names).size !== names.length) ctx.addIssue({ code: 'custom', message: 'Each quality must have a different name' });
  const options = getProductOptionLists(variants);
  if (options.shades.length > 500) ctx.addIssue({ code: 'custom', path: [0, 'shades'], message: 'Use at most 500 shades for the product' });
  if (options.packSizes.length > 500) ctx.addIssue({ code: 'custom', path: [0, 'packSizes'], message: 'Use at most 500 pack sizes for the product' });
}).transform(normalizeProductVariants);
export const catalogItemSchema = z.object({
  type: z.enum(['product', 'shade', 'pack_size', 'quality']),
  name: catalogName,
  variants: productVariantsSchema.nullable().optional(),
}).superRefine((item, ctx) => {
  if (item.type !== 'product' && item.variants != null) ctx.addIssue({ code: 'custom', path: ['variants'], message: 'Only products have quality and packing options' });
});
export const updateCatalogItemSchema = z.object({
  name: catalogName.optional(),
  variants: productVariantsSchema.nullable().optional(),
}).refine(value => value.name !== undefined || value.variants !== undefined, 'Choose product details to update');
