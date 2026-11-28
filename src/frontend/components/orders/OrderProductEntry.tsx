import type { Ref } from 'react';
import { Check, Package, Plus } from 'lucide-react';
import { Button, QuantityStepper, SearchSelect } from '@frontend/components/ui';
import type { CatalogLists } from '@shared/api-types';
import { getProductOptions } from '@shared/product-options';
import type { OrderSelection } from '@frontend/lib/orders/order-draft';

interface Props {
  catalog: CatalogLists;
  selection: OrderSelection;
  editingIndex: number | null;
  itemCount: number;
  maxItems: number;
  fields: Record<string, string>;
  notice: string;
  entryRef: Ref<HTMLElement>;
  onSelectProduct: (product: string) => void;
  onChange: (patch: Partial<OrderSelection>) => void;
  onClear: () => void;
  onAdd: () => void;
}

export function OrderProductEntry({
  catalog, selection, editingIndex, itemCount, maxItems, fields, notice,
  entryRef, onSelectProduct, onChange, onClear, onAdd,
}: Props) {
  const product = catalog.products.find(item => item.name === selection.product);
  const choices = getProductOptions(catalog, selection.product);
  const editing = editingIndex !== null;
  const unavailableQuality = selection.quality && !choices.qualities.includes(selection.quality);

  return (
    <section className="card product-card order-entry-card" ref={entryRef} aria-label="Add products">
      <div className="product-card-heading">
        <span className="icon-tile"><Package size={22} /></span>
        <div className="field">
          <label htmlFor="order-product">Product</label>
          <select id="order-product" className="select product-select" aria-label="Product 1" value={selection.product} onChange={event => onSelectProduct(event.target.value)}>
            <option value="">Choose a product</option>
            {selection.product && !product && <option value={selection.product} disabled>{selection.product} (unavailable)</option>}
            {catalog.products.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select>
          {fields.product && <span className="field-error">{fields.product}</span>}
        </div>
      </div>
      {!product ? (
        <div className="card-body">
          <p className="field-hint">{selection.product ? 'This product is no longer available. Choose another product.' : 'Choose a product to see its options.'}</p>
          {fields.options && <p className="field-error" role="alert">{fields.options}</p>}
          {(selection.product || editing) && <Button type="button" variant="ghost" onClick={onClear}>{editing ? 'Cancel edit' : 'Clear selection'}</Button>}
        </div>
      ) : (
        <form className="shade-line shade-line-active order-entry-form" noValidate onSubmit={event => { event.preventDefault(); onAdd(); }}>
          {editing && <div className="shade-line-top"><span className="eyebrow">Editing item {editingIndex + 1}</span></div>}
          {(choices.qualities.length > 0 || selection.quality) && (
            <div className="field">
              <label htmlFor="order-quality">Quality</label>
              <select id="order-quality" className="select" value={selection.quality} onChange={event => onChange({ quality: event.target.value })}>
                <option value="">{choices.qualities.length ? 'Choose a quality' : 'No quality'}</option>
                {unavailableQuality && <option value={selection.quality} disabled>{selection.quality} (unavailable)</option>}
                {choices.qualities.map(quality => <option key={quality} value={quality}>{quality}</option>)}
              </select>
              {fields.quality && <span className="field-error">{fields.quality}</span>}
            </div>
          )}
          {choices.shades.length > 0 && <SearchSelect key={selection.product} label="Shade" value={selection.shade} onChange={shade => onChange({ shade })} options={choices.shades} placeholder="Search by shade name or code…" />}
          {!choices.shades.length && selection.shade && (
            <div className="field">
              <span className="label">Shade</span>
              <p className="field-hint">{selection.shade} is no longer used for this product.</p>
              <Button type="button" variant="ghost" onClick={() => onChange({ shade: '' })}>Clear shade</Button>
            </div>
          )}
          {fields.shade && <p className="field-error">{fields.shade}</p>}
          <div className="line-options">
            <div className="field">
              <span className="label">Pack size</span>
              <div className="chips" role="radiogroup" aria-label="Pack size">
                {choices.packSizes.map(size => (
                  <button key={size.name} type="button" role="radio" aria-checked={selection.packSize === size.name} className={`chip ${selection.packSize === size.name ? 'chip-selected' : ''}`} onClick={() => onChange({ packSize: size.name })}>
                    {size.name}
                  </button>
                ))}
              </div>
              {fields.packSize && <span className="field-error">{fields.packSize}</span>}
            </div>
            <div className="field">
              <span className="label">Number of packs</span>
              <QuantityStepper value={selection.quantity} onChange={quantity => onChange({ quantity })} />
              {fields.quantity && <span className="field-error">{fields.quantity}</span>}
            </div>
          </div>
          {fields.options && <p className="field-error" role="alert">{fields.options}</p>}
          <div className="order-entry-actions">
            <Button variant="ghost" type="button" onClick={onClear}>{editing ? 'Cancel edit' : 'Clear selection'}</Button>
            <Button variant="primary" type="submit" disabled={!editing && itemCount >= maxItems}>
              {editing ? <Check size={18} /> : <Plus size={18} />}{editing ? 'Save item' : 'Add'}
            </Button>
          </div>
          {itemCount >= maxItems && !editing && <p className="field-hint">200 items maximum. You can edit or remove added items.</p>}
        </form>
      )}
      {notice && <p className="order-entry-notice" role="status">{notice}</p>}
    </section>
  );
}
