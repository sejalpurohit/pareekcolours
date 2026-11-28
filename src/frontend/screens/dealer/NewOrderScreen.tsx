'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowLeft, Check, CheckCircle2, Truck, MapPin } from 'lucide-react';
import { api, ApiError } from '@frontend/api-client/client';
import { createOrder } from '@frontend/api-client/orders';
import { listTransportOptions } from '@frontend/api-client/transports';
import type { CatalogLists } from '@shared/api-types';
import type { DeliveryType } from '@shared/types';
import { newOrderSchema, orderItemSchema } from '@shared/schemas/order';
import { getOrderItemIssue, getOrderingCatalog } from '@shared/product-options';
import { DELIVERY_LABEL } from '@shared/delivery-type';
import { Button, PageHeader, Spinner, ErrorState } from '@frontend/components/ui';
import { OrderProductEntry } from '@frontend/components/orders/OrderProductEntry';
import { AddedOrderItems } from '@frontend/components/orders/AddedOrderItems';
import { OrderReview } from '@frontend/components/orders/OrderReview';
import { newOrderSelection, orderItemFromSelection, selectionFromLine, type OrderLine, type OrderSelection } from '@frontend/lib/orders/order-draft';
import { issuesToFieldErrors } from '@shared/validation';

const MAX_ITEMS = 200;

export default function NewOrderScreen() {
  const catalog = useQuery({
    queryKey: ['catalog'],
    queryFn: () => api<CatalogLists>('/api/catalog'),
    refetchOnWindowFocus: 'always',
  });
  const orderingCatalog = catalog.data ? getOrderingCatalog(catalog.data) : undefined;
  const client = useQueryClient();
  const entry = useRef<HTMLElement>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [selection, setSelection] = useState<OrderSelection>(() => newOrderSelection());
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [selectionDirty, setSelectionDirty] = useState(false);
  const [selectionFields, setSelectionFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [delivery, setDelivery] = useState<DeliveryType | ''>('');
  const [remark, setRemark] = useState('');
  const [step, setStep] = useState(1);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');
  const [transportId, setTransportId] = useState('');
  const transportOptions = useQuery({
    queryKey: ['transport-options'],
    queryFn: listTransportOptions,
    enabled: delivery === 'transport' && !success,
    refetchOnWindowFocus: 'always',
    retry: false,
  });
  const selectedTransport = transportOptions.data?.find(transport => transport.id === transportId);
  const orderTransportId = delivery === 'transport' ? transportId || null : null;
  const items = lines.map(orderItemFromSelection);
  const productCount = new Set(items.map(item => item.product)).size;
  const itemCount = items.length;
  const packCount = items.reduce((count, item) => count + item.quantity, 0);
  const orderInput = { deliveryType: delivery, transportId: orderTransportId, deliveryAddress: null, remark, items };

  function updateSelection(patch: Partial<OrderSelection>) {
    setSelection(current => ({ ...current, ...patch }));
    setSelectionDirty(true);
    setSelectionFields({});
    setNotice('');
    setError('');
  }

  function selectProduct(product: string) {
    setSelection(newOrderSelection(product));
    setSelectionDirty(false);
    setSelectionFields({});
    setNotice('');
    setError('');
  }

  function clearSelection() {
    setSelection(newOrderSelection(selection.product));
    setEditingKey(null);
    setSelectionDirty(false);
    setSelectionFields({});
    setNotice('');
    setError('');
  }

  function selectionErrors(value: OrderSelection) {
    const item = orderItemFromSelection(value);
    const result = orderItemSchema.safeParse(item);
    const next: Record<string, string> = result.success ? {} : issuesToFieldErrors(result.error.issues);
    const issue = orderingCatalog ? getOrderItemIssue(orderingCatalog, item) : null;
    if (issue) next[issue.field] = issue.message;
    return next;
  }

  function addSelection() {
    const next = selectionErrors(selection);
    if (!editingKey && lines.length >= MAX_ITEMS) next.options = 'Use at most 200 items. Remove an item before adding another.';
    if (Object.keys(next).length) {
      setSelectionFields(next);
      setNotice('');
      return;
    }
    const key = editingKey ?? crypto.randomUUID();
    setLines(current => editingKey
      ? current.map(line => line.key === editingKey ? { ...selection, key } : line)
      : [...current, { ...selection, key }]);
    setSelection(newOrderSelection());
    setEditingKey(null);
    setSelectionDirty(false);
    setSelectionFields({});
    setFields({});
    setError('');
    setNotice(editingKey ? 'Item updated.' : 'Item added. Choose a product to add another item.');
  }

  function editLine(line: OrderLine) {
    if (selectionDirty || editingKey) {
      setSelectionFields({
        options: editingKey
          ? 'Save this item or cancel the edit before editing another item.'
          : 'Add or clear the current selection before editing an item.',
      });
    } else {
      setSelection(selectionFromLine(line));
      setEditingKey(line.key);
      setSelectionFields({});
      setNotice('');
      setError('');
    }
    entry.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }

  function removeLine(key: string) {
    setLines(current => current.filter(line => line.key !== key));
    if (editingKey === key) clearSelection();
    setFields({});
    setError('');
    setNotice('Item removed.');
  }

  function validationErrors() {
    const result = newOrderSchema.safeParse(orderInput);
    const next: Record<string, string> = result.success ? {} : issuesToFieldErrors(result.error.issues);
    if (!items.length) next.items = 'Add at least one item to your order.';
    if (delivery === 'transport') {
      if (transportOptions.isFetching) next.transportId = 'Wait for transports to finish loading.';
      else if (transportOptions.error) next.transportId = 'Load the available transports before continuing.';
      else if (!transportOptions.data?.length) next.transportId = 'No transports are available. Contact your admin.';
      else if (!selectedTransport) next.transportId = transportId ? 'This transport is no longer available. Choose another transport.' : 'Choose a transport';
    }
    if (orderingCatalog) items.forEach((item, index) => {
      const issue = getOrderItemIssue(orderingCatalog, item);
      const hasSchemaErrors = Object.keys(next).some(path => path.startsWith(`items.${index}.`));
      if (issue && (issue.field === 'quality' || !hasSchemaErrors)) next[`items.${index}.${issue.field}`] = issue.message;
    });
    return next;
  }

  function showValidationErrors(next: Record<string, string>) {
    setFields(next);
    setError('Check the highlighted fields before continuing.');
    setStep(1);
    const path = Object.keys(next).find(key => key.startsWith('items.'));
    const index = path ? Number(path.split('.')[1]) : NaN;
    if (Number.isInteger(index) && lines[index]) {
      const line = lines[index];
      setSelection(selectionFromLine(line));
      setEditingKey(line.key);
      setSelectionDirty(false);
      setSelectionFields(selectionErrors(line));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function review() {
    if (selectionDirty || editingKey) {
      setSelectionFields({
        options: editingKey
          ? 'Save this item or cancel the edit before reviewing your order.'
          : 'Click Add to include this selection, or clear it before reviewing your order.',
      });
      setNotice('');
      entry.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      return;
    }
    const next = validationErrors();
    if (Object.keys(next).length) {
      if (!items.length) setSelectionFields(selectionErrors(selection));
      showValidationErrors(next);
      return;
    }
    setFields({});
    setError('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit() {
    if (submitting) return;
    const next = validationErrors();
    if (Object.keys(next).length) {
      showValidationErrors(next);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await createOrder(newOrderSchema.parse(orderInput));
      setSuccess(result.orderId);
      void client.invalidateQueries({ queryKey: ['orders'] });
      void client.invalidateQueries({ queryKey: ['order-summary'] });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Your order could not be placed. Please try again.');
      if (caught instanceof ApiError && caught.code === 'transport_unavailable') {
        showValidationErrors({ transportId: caught.message });
        void transportOptions.refetch();
      }
      if (caught instanceof ApiError && caught.code === 'item_unavailable') {
        setStep(1);
        void catalog.refetch();
      }
      if (caught instanceof ApiError && caught.fields) {
        showValidationErrors(caught.fields);
        setError(caught.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function chooseDelivery(type: DeliveryType) {
    setDelivery(type);
    if (type === 'direct_delivery') setTransportId('');
    setFields({});
    setError('');
  }

  function chooseTransport(id: string) {
    setTransportId(id);
    setFields(current => {
      const next = { ...current };
      delete next.transportId;
      return next;
    });
    setError('');
  }

  function startNewOrder() {
    setSuccess('');
    setStep(1);
    setLines([]);
    setSelection(newOrderSelection());
    setEditingKey(null);
    setSelectionDirty(false);
    setSelectionFields({});
    setNotice('');
    setDelivery('');
    setTransportId('');
    setRemark('');
    setFields({});
    setError('');
  }

  if (catalog.isPending) return <Spinner label="Loading products…" />;
  if (catalog.error) return <ErrorState error={catalog.error} retry={() => catalog.refetch()} />;
  if (!orderingCatalog) return <Spinner label="Loading products…" />;
  if (success) return (
    <div className="order-success">
      <span className="success-icon"><CheckCircle2 size={40} strokeWidth={1.4} /></span>
      <h1>Order {success} placed</h1>
      <p>Track this order from your orders page.</p>
      <Button href={`/orders/${success}`} variant="primary">View order <ArrowRight size={18} /></Button>
      <Button onClick={startNewOrder}>New order</Button>
    </div>
  );
  const data = orderingCatalog;
  const noCatalog = !data.products.length;

  return <div className="new-order-page">
    <PageHeader title="New order" back={{ href: '/orders', label: 'Your orders' }} />
    <div className="form-progress">
      <div className="form-progress-step complete"><span>{step === 2 ? <Check size={15} /> : '1'}</span><b>Add products</b></div>
      <div className="form-progress-line" />
      <div className={`form-progress-step ${step === 2 ? 'complete' : ''}`}><span>2</span><b>Review order</b></div>
    </div>
    <p className="sr-only">Step {step} of 2: {step === 1 ? 'add products' : 'review'}</p>
    {error && <ErrorState error={new Error(error)} />}
    {noCatalog && <div className="banner banner-info">The catalogue is being prepared. Please contact your admin before placing an order.</div>}
    {step === 1 ? <>
      {itemCount > 0 && <AddedOrderItems lines={lines} editingKey={editingKey} maxItems={MAX_ITEMS} fields={fields} onEdit={editLine} onRemove={removeLine} />}
      <OrderProductEntry
        catalog={data}
        selection={selection}
        editingIndex={editingKey ? lines.findIndex(line => line.key === editingKey) : null}
        itemCount={itemCount}
        maxItems={MAX_ITEMS}
        fields={selectionFields}
        notice={notice}
        entryRef={entry}
        onSelectProduct={selectProduct}
        onChange={updateSelection}
        onClear={clearSelection}
        onAdd={addSelection}
      />
      {fields.items && <p className="field-error" role="alert">{fields.items}</p>}
      <section className="card card-body delivery-card">
        <h2>Delivery details</h2>
        <div className="field">
          <span className="label">Delivery</span>
          <div className="delivery-options" role="radiogroup" aria-label="Delivery">
            {(['direct_delivery', 'transport'] as const).map(type => (
              <button type="button" className={`delivery-choice ${delivery === type ? 'selected' : ''}`} key={type} role="radio" aria-checked={delivery === type} onClick={() => chooseDelivery(type)}>
                {type === 'transport' ? <Truck size={20} /> : <MapPin size={20} />}
                <span>{DELIVERY_LABEL[type]}</span>
                <span className="radio-dot">{delivery === type && <span />}</span>
              </button>
            ))}
          </div>
          {fields.deliveryType && <span className="field-error">Choose a delivery method</span>}
        </div>
        {delivery === 'transport' && (
          <div className="field">
            <label htmlFor="order-transport">Transport company</label>
            <select id="order-transport" className="select" value={transportId} disabled={transportOptions.isFetching || !!transportOptions.error || !transportOptions.data?.length} aria-required="true" aria-invalid={!!fields.transportId} aria-describedby="order-transport-feedback" onChange={event => chooseTransport(event.target.value)}>
              <option value="">Choose a transport</option>
              {transportId && !selectedTransport && <option value={transportId} disabled>Selected transport (unavailable)</option>}
              {transportOptions.data?.map(transport => <option key={transport.id} value={transport.id}>{transport.name}</option>)}
            </select>
            <div id="order-transport-feedback">
              {transportOptions.isFetching ? (
                <p className="field-hint" role="status">Loading transports…</p>
              ) : transportOptions.error ? (
                <div role="alert">
                  <p className="field-error">Could not load transports. Please try again.</p>
                  <Button type="button" variant="ghost" onClick={() => { void transportOptions.refetch(); }}>Retry loading transports</Button>
                </div>
              ) : !transportOptions.data?.length ? (
                <p className="field-hint">No transports are available. Contact your admin.</p>
              ) : null}
              {fields.transportId && <p className="field-error">{fields.transportId}</p>}
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="remark">Remark <span className="muted">(optional)</span></label>
          <textarea id="remark" className="input textarea" rows={3} maxLength={1000} value={remark} placeholder="Delivery notes or special instructions" onChange={event => setRemark(event.target.value)} />
          <span className="character-count">{remark.length} / 1,000</span>
        </div>
      </section>
    </> : <OrderReview items={items} delivery={delivery} transportName={selectedTransport?.name} remark={remark} />}
    <div className="summary-bar">
      <div>
        <strong>{productCount} {productCount === 1 ? 'product' : 'products'}</strong>
        <span>{itemCount} {itemCount === 1 ? 'item' : 'items'}, {packCount.toLocaleString('en-IN')} packs</span>
      </div>
      <div className="summary-actions">
        {step === 2 && <Button disabled={submitting} onClick={() => { setStep(1); setError(''); }}><ArrowLeft size={16} />Edit</Button>}
        <Button variant="primary" disabled={noCatalog && step === 1} loading={submitting} onClick={step === 1 ? review : submit}>
          {step === 1 ? 'Review' : 'Submit order'}<ArrowRight size={17} />
        </Button>
      </div>
    </div>
    <Link className="sr-only" href="/orders">Cancel order</Link>
  </div>;
}
