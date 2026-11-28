'use client';

import { Plus, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { ProductForm } from '@frontend/components/admin/ProductForm';
import { CatalogList } from '@frontend/components/admin/CatalogList';
import { useCatalog } from '@frontend/hooks/useCatalog';
import { deleteCatalogItem } from '@frontend/api-client/catalog';
import { ProductConfigurationDialog } from '@frontend/components/admin/ProductConfigurationDialog';
import { ManagementDialog } from '@frontend/components/admin/ManagementDialog';
import type { CatalogItem } from '@shared/api-types';

export default function ProductsScreen() {
  const { catalog, loading, error, refresh } = useCatalog();
  const [configuring, setConfiguring] = useState<CatalogItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function remove(id: string) { await deleteCatalogItem(id); await refresh(); }
  function closeAdd() { if (!busy) setAdding(false); }
  return <>
    <header className="page-header"><div><h1 className="page-title">Products</h1><p className="page-description">Products appear for dealers and salesmen once their options are configured and available.</p><span className="badge">{catalog.products.length} products</span></div><button type="button" className="btn btn-primary" disabled={loading} onClick={() => { setNotice(''); setAdding(true); }}><Plus size={18} />Add product</button></header>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <div className="error-message" role="alert">{error} <button className="btn btn-ghost" type="button" onClick={refresh}><RotateCw size={16} />Retry</button></div>}
    <section className="card"><div className="card-header"><h2>All products <span className="count">{catalog.products.length}</span></h2><span className="muted">Admin-managed catalog</span></div><div className="card-body">{loading ? <p role="status">Loading products…</p> : <CatalogList items={catalog.products} onDelete={remove} onConfigure={setConfiguring} noun="product" />}</div></section>
    {adding && <ManagementDialog title="Add product" busy={busy} onClose={closeAdd}><ProductForm catalog={catalog} onBusyChange={setBusy} onCancel={closeAdd} onSaved={async () => { await refresh(); setAdding(false); setNotice('Product added.'); }} /></ManagementDialog>}
    {configuring && <ProductConfigurationDialog product={configuring} catalog={catalog} onSaved={refresh} onClose={() => setConfiguring(null)} />}
  </>;
}
