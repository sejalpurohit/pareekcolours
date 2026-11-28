'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import { api } from '@frontend/api-client/client';
import { exportProductionData, getProductionData } from '@frontend/api-client/production';
import { ManagementDialog } from '@frontend/components/admin/ManagementDialog';
import { Button, EmptyState, ErrorState, Field, PageHeader, Spinner, StatusPill } from '@frontend/components/ui';
import { ORDER_STATUSES, STATUS_LABEL } from '@shared/order-status';
import { formatDateTime } from '@shared/format';
import { productionQuerySchema } from '@shared/schemas/production';
import type { ProductionRow } from '@shared/api-types';

const number = new Intl.NumberFormat('en-IN');
const rowKey = (row: ProductionRow) => JSON.stringify([row.product, row.quality, row.shade, row.packSize]);

function ProductionDetails({ row, onClose }: { row: ProductionRow; onClose: () => void }) {
  return <ManagementDialog title="Production details" onClose={onClose}>
    <div className="production-details">
      <h3 className="production-detail-heading">{row.product}</h3>
      <dl className="production-details-summary">
        <div><dt>Quality</dt><dd>{row.quality ?? 'No quality'}</dd></div>
        <div><dt>Shade</dt><dd>{row.shade ?? 'No shade'}</dd></div>
        <div><dt>Pack size</dt><dd>{row.packSize}</dd></div>
        <div><dt>Total packs</dt><dd>{number.format(row.packs)}</dd></div>
      </dl>
      <h3>Contributing orders <span className="count">{row.orderCount}</span></h3>
      <ul className="production-order-list">
        {row.orders.map(order => <li className="production-order-card" key={order.orderId}>
          <div className="row-between"><Link className="order-id" href={`/admin/orders/${encodeURIComponent(order.orderId)}`}>{order.orderId}</Link><StatusPill status={order.status} /></div>
          <div className="production-order-meta"><span>{order.placedBy.fullName}<small>{order.placedBy.role === 'dealer' ? 'Dealer' : 'Salesman'}</small></span><strong>{number.format(order.packs)} packs</strong></div>
          <p className="muted">{formatDateTime(order.createdAt)} IST</p>
        </li>)}
      </ul>
      <div className="form-actions"><Button onClick={onClose}>Close</Button></div>
    </div>
  </ManagementDialog>;
}

export default function ProductionDataScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const urlQuery = params.toString();
  const committedQuery = useRef(urlQuery);
  const latestQuery = useRef(urlQuery);
  const [navigating, startNavigation] = useTransition();
  useEffect(() => {
    if (!navigating && committedQuery.current !== urlQuery) {
      committedQuery.current = urlQuery;
      latestQuery.current = urlQuery;
    }
  }, [urlQuery, navigating]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const product = params.get('product') || '';
  const quality = params.get('quality') || '';
  const noQuality = params.get('noQuality') === 'true';
  const status = params.get('status') || 'pending';
  const search = params.get('search') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const selected = { product, quality, noQuality: params.get('noQuality') || '', status, search, from, to };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(selected)) if (value) query.set(key, value);
  const queryString = query.toString();
  const validation = productionQuerySchema.safeParse(Object.fromEntries(query));
  const validationError = validation.success ? null : new Error(validation.error.issues[0]?.message || 'Check the production filters.');
  const options = useQuery({
    queryKey: ['production-options', product],
    queryFn: () => api<{ products: string[]; qualities?: (string | null)[] }>(`/api/orders/products${product ? `?${new URLSearchParams({ product })}` : ''}`),
    refetchInterval: 60000,
    enabled: product.length <= 100,
  });
  const report = useQuery({ queryKey: ['production-data', queryString], queryFn: () => getProductionData(queryString), enabled: validation.success, refetchInterval: 60000, refetchOnMount: 'always' });
  const data = validation.success && report.isSuccess ? report.data : undefined;
  const qualities = options.data?.qualities ?? [];
  const qualityValue = noQuality ? 'no-quality' : quality ? `quality:${quality}` : '';
  const hasFilters = Boolean(product || quality || params.get('noQuality') || search || from || to || status !== 'pending');
  const detail = data?.rows.find(row => rowKey(row) === selectedKey);

  function replaceFilters(next: URLSearchParams) {
    // Keep rapid changes together before Next commits the updated search params.
    const query = next.toString();
    latestQuery.current = query;
    setSelectedKey(null);
    startNavigation(() => router.replace(`/admin/production${query ? `?${query}` : ''}`, { scroll: false }));
  }

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(latestQuery.current);
    if (value && !(key === 'status' && value === 'pending')) next.set(key, value); else next.delete(key);
    if (key === 'product') { next.delete('quality'); next.delete('noQuality'); }
    replaceFilters(next);
  }

  function updateQuality(value: string) {
    const next = new URLSearchParams(latestQuery.current);
    next.delete('quality'); next.delete('noQuality');
    if (value === 'no-quality') next.set('noQuality', 'true');
    else if (value.startsWith('quality:')) next.set('quality', value.slice(8));
    replaceFilters(next);
  }

  function clearFilters() { replaceFilters(new URLSearchParams()); }

  async function download() {
    if (!data || navigating || report.isFetching || !validation.success) return;
    setExporting(true); setExportError(null);
    try { await exportProductionData(queryString); } catch (error) { setExportError(error); } finally { setExporting(false); }
  }

  return <div className="production-data-page">
    <PageHeader title="Production Data" description="Combined pack quantities by product, quality, shade and pack size." action={<div className="production-actions">
      <Button disabled={navigating || !validation.success || report.isFetching} onClick={() => void report.refetch()} aria-label="Refresh production data"><RefreshCw size={17} />Refresh</Button>
      <Button loading={exporting} disabled={navigating || !data || report.isFetching || !validation.success} onClick={download}><Download size={17} />Export Excel</Button>
    </div>} />
    {exportError != null && <ErrorState error={exportError} />}
    {data && <section className="production-stats" aria-label="Production totals">
      <div className="card production-stat"><span>Packs ordered</span><strong>{number.format(data.summary.totalPacks)}</strong></div>
      <div className="card production-stat"><span>Matching orders</span><strong>{number.format(data.summary.orderCount)}</strong></div>
      <div className="card production-stat"><span>Production lines</span><strong>{number.format(data.summary.groupCount)}</strong></div>
      <div className="card production-stat"><span>Dealers &amp; salesmen</span><strong>{number.format(data.summary.accountCount)}</strong></div>
    </section>}
    <section className="card production-filters" aria-label="Production filters">
      <div>
        <div className="production-filter-grid">
          <Field label="Product" htmlFor="production-product"><select className="select" id="production-product" value={product} disabled={options.isPending} onChange={event => updateFilter('product', event.target.value)}><option value="">All products</option>{product && !options.data?.products.includes(product) && <option value={product}>{product}</option>}{options.data?.products.map(name => <option value={name} key={name}>{name}</option>)}</select></Field>
          <Field label="Quality" htmlFor="production-quality"><select className="select" id="production-quality" value={qualityValue} disabled={!product || options.isPending} onChange={event => updateQuality(event.target.value)}><option value="">{product ? 'All qualities' : 'Select product first'}</option>{quality && !qualities.includes(quality) && <option value={`quality:${quality}`}>{quality}</option>}{noQuality && !qualities.includes(null) && <option value="no-quality">No quality</option>}{qualities.map(name => <option value={name === null ? 'no-quality' : `quality:${name}`} key={name === null ? 'no-quality' : `quality:${name}`}>{name ?? 'No quality'}</option>)}</select></Field>
          <Field label="Order status" htmlFor="production-status"><select className="select" id="production-status" value={status} onChange={event => updateFilter('status', event.target.value)}><option value="pending">Pending production</option><option value="all">All statuses</option>{ORDER_STATUSES.map(value => <option value={value} key={value}>{STATUS_LABEL[value]}</option>)}</select></Field>
        </div>
        <div className="production-filter-grid production-filter-dates">
          <Field label="Search" htmlFor="production-search"><input className="input" id="production-search" type="search" maxLength={100} placeholder="Product, shade, pack size, order or account…" value={search} onChange={event => updateFilter('search', event.target.value)} /></Field>
          <Field label="From date (IST)" htmlFor="production-from"><input className="input" id="production-from" type="date" value={from} max={to || undefined} onChange={event => updateFilter('from', event.target.value)} /></Field>
          <Field label="To date (IST)" htmlFor="production-to"><input className="input" id="production-to" type="date" value={to} min={from || undefined} onChange={event => updateFilter('to', event.target.value)} /></Field>
        </div>
        <div className="production-filter-foot"><p className="field-hint">Pending production includes Created, Confirmed and In production. Quantities are ordered packs for the selected statuses.</p>{hasFilters && <Button variant="ghost" onClick={clearFilters}>Clear filters</Button>}</div>
        {options.error && <ErrorState error={options.error} retry={() => void options.refetch()} />}
      </div>
    </section>
    <section className="card production-panel">
      <div className="section-heading"><h2>Consolidated production {data && <span className="count">{number.format(data.summary.groupCount)}</span>}</h2>{data && <span className="list-hint">{number.format(data.summary.totalPacks)} packs</span>}</div>
      {validationError ? <ErrorState error={validationError} /> : report.isPending ? <Spinner label="Loading production data…" /> : report.error ? <ErrorState error={report.error} retry={() => void report.refetch()} /> : !data?.rows.length ? <EmptyState title="No matching production data" description="Try another product, status or date range." action={hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : undefined} /> : <div className="table-wrap"><table className="data-table production-table" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader">Product</th><th role="columnheader">Quality</th><th role="columnheader">Shade</th><th role="columnheader">Pack size</th><th role="columnheader">Total packs</th><th role="columnheader">Orders</th><th role="columnheader"><span className="sr-only">Details</span></th></tr></thead><tbody role="rowgroup">{data.rows.map(row => <tr key={rowKey(row)} role="row"><td role="cell" data-label="Product"><strong>{row.product}</strong></td><td role="cell" data-label="Quality">{row.quality ?? '—'}</td><td role="cell" data-label="Shade">{row.shade ?? '—'}</td><td role="cell" data-label="Pack size">{row.packSize}</td><td className="production-number" role="cell" data-label="Total packs">{number.format(row.packs)}</td><td className="production-number" role="cell" data-label="Orders">{number.format(row.orderCount)}</td><td role="cell" data-label="Actions"><Button onClick={() => setSelectedKey(rowKey(row))} aria-label={`View orders for ${[row.product, row.quality, row.shade, row.packSize].filter(Boolean).join(', ')}`}>Details</Button></td></tr>)}</tbody></table></div>}
    </section>
    <p className="page-footnote">Production data refreshes automatically. Dates use IST.</p>
    {detail && <ProductionDetails row={detail} onClose={() => setSelectedKey(null)} />}
  </div>;
}
