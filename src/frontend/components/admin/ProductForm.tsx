'use client';

import Link from 'next/link';
import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { CatalogItem, CatalogLists } from '@shared/api-types';
import { getProductOptionLists, productVariantsFromOptions, type ProductOptionLists } from '@shared/product-options';
import { catalogItemSchema, normalizeName } from '@shared/schemas/catalog';
import { addCatalogItem, updateCatalogItem } from '@frontend/api-client/catalog';
import { errorMessage } from '@frontend/lib/errors';
import { MasterMultiSelect } from './MasterMultiSelect';

const emptyOptions = (): ProductOptionLists => ({ qualities: [], shades: [], packSizes: [] });
const matches = (first: string, second: string) => first.toLowerCase() === second.toLowerCase();
const available = (options: CatalogItem[], value: string) => options.some(option => !option.deletedAt && matches(option.name, value));

export function ProductForm({ catalog, product, onSaved, onCancel, onBusyChange }: {
  catalog: CatalogLists;
  product?: CatalogItem;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const id = useId();
  const [name, setName] = useState(product?.name ?? '');
  const [options, setOptions] = useState<ProductOptionLists>(() => product?.variants?.length
    ? getProductOptionLists(product.variants)
    : product ? { qualities: [], shades: catalog.shades.filter(option => !option.deletedAt).map(option => option.name), packSizes: catalog.packSizes.filter(option => !option.deletedAt).map(option => option.name) } : emptyOptions());
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function changed() { setFields({}); setError(''); }

  function changeOptions(key: keyof ProductOptionLists, values: string[]) {
    setOptions(current => ({ ...current, [key]: values }));
    changed();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Record<string, string> = {};
    const cleanName = normalizeName(name);
    if (!cleanName) next.name = 'A product name is required.';
    if (cleanName.length > 100) next.name = 'Use at most 100 characters.';
    if (options.qualities.some(quality => !available(catalog.qualities, quality))) next.qualities = 'Remove unavailable qualities and choose from Product Options.';
    if (options.shades.some(shade => !available(catalog.shades, shade))) next.shades = 'Remove unavailable shades and choose from Product Options.';
    if (!options.packSizes.length) next.packSizes = 'Choose at least one pack size.';
    else if (options.packSizes.some(size => !available(catalog.packSizes, size))) next.packSizes = 'Remove unavailable pack sizes and choose from Product Options.';
    setFields(next); setError('');
    if (Object.keys(next).length) return;
    const parsed = catalogItemSchema.safeParse({ type: 'product', name: cleanName, variants: productVariantsFromOptions(options) });
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    setBusy(true); onBusyChange?.(true);
    try {
      if (product) await updateCatalogItem(product.id, { name: parsed.data.name, variants: parsed.data.variants });
      else {
        await addCatalogItem(parsed.data);
        setName(''); setOptions(emptyOptions());
      }
      await onSaved();
    } catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); onBusyChange?.(false); }
  }

  return <form className="product-form stack" onSubmit={submit} noValidate>
    <div className="field"><label htmlFor={`${id}-name`}>Product name</label><input id={`${id}-name`} className="input" required maxLength={100} value={name} placeholder="e.g. Interior Emulsion" disabled={busy} aria-invalid={!!fields.name} aria-describedby={fields.name ? `${id}-name-error` : undefined} onChange={event => { setName(event.target.value); changed(); }} />{fields.name && <p className="field-error" id={`${id}-name-error`} role="alert">{fields.name}</p>}</div>
    <fieldset className="product-options-group stack" role="group" aria-label="Product options">
      <legend>Product options</legend>
      {product?.variants == null && product && <p className="field-hint">This product is not configured for ordering. Saving will use only the options selected below.</p>}
      <div className="product-option-fields">
        <MasterMultiSelect label="Qualities" optional options={catalog.qualities} values={options.qualities} disabled={busy} error={fields.qualities} onChange={values => changeOptions('qualities', values)} />
        <MasterMultiSelect label="Shades" optional options={catalog.shades} values={options.shades} disabled={busy} error={fields.shades} onChange={values => changeOptions('shades', values)} />
        <MasterMultiSelect label="Pack sizes" options={catalog.packSizes} values={options.packSizes} disabled={busy} error={fields.packSizes} onChange={values => changeOptions('packSizes', values)} />
      </div>
      <p className="field-hint">Quality and shades are optional. Select at least one pack size.</p>
      <p className="field-hint">Add new <Link href="/admin/product-options#qualities">qualities</Link>, <Link href="/admin/product-options#shades">shades</Link> and <Link href="/admin/product-options#pack-sizes">pack sizes</Link> in Product Options.</p>
    </fieldset>
    {error && <p role="alert" className="error-message">{error}</p>}
    <div className="form-actions">{onCancel && <button type="button" className="btn btn-secondary" disabled={busy} onClick={onCancel}>Cancel</button>}<button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>{!product && <Plus size={17} />}{busy ? (product ? 'Saving…' : 'Adding…') : product ? 'Save product' : 'Add product'}</button></div>
  </form>;
}
