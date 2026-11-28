'use client';

import { useState } from 'react';
import { Layers, Layers3, Tags, RotateCw, Plus } from 'lucide-react';
import { CatalogForm } from '@frontend/components/admin/CatalogForm';
import { CatalogList } from '@frontend/components/admin/CatalogList';
import { ManagementDialog } from '@frontend/components/admin/ManagementDialog';
import { useCatalog } from '@frontend/hooks/useCatalog';
import { deleteCatalogItem } from '@frontend/api-client/catalog';

const sections = [
  { id: 'qualities', title: 'Qualities', noun: 'quality', type: 'quality', Icon: Tags },
  { id: 'shades', title: 'Shades', noun: 'shade', type: 'shade', Icon: Layers },
  { id: 'pack-sizes', title: 'Pack sizes', noun: 'pack size', type: 'pack_size', Icon: Layers3 },
] as const;

export default function ProductOptionsScreen() {
  const { catalog, loading, error, refresh } = useCatalog();
  const [adding, setAdding] = useState<typeof sections[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function remove(id: string) { await deleteCatalogItem(id); await refresh(); }
  function closeAdd() { if (!busy) setAdding(null); }
  return <>
    <header className="page-header"><div><h1 className="page-title">Product Options</h1><p className="page-description">Manage qualities, shades and pack sizes together, then select them for each product.</p></div></header>
    <nav className="chips product-options-links" aria-label="Product option categories">{sections.map(section => <a key={section.id} className="chip" href={`#${section.id}`}>{section.title}</a>)}</nav>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <div className="error-message" role="alert">{error} <button className="btn btn-ghost" type="button" onClick={refresh}><RotateCw size={16} />Retry</button></div>}
    <div className="stack">{sections.map(section => {
      const { id, title, noun, type, Icon } = section;
      const items = type === 'quality' ? catalog.qualities : type === 'shade' ? catalog.shades : catalog.packSizes;
      return <section className="card product-option-master" key={id} id={id} aria-labelledby={`${id}-heading`}>
        <div className="card-header"><h2 id={`${id}-heading`}><Icon size={20} /> {title} <span className="count">{items.length}</span></h2><button type="button" className="btn btn-primary" disabled={loading} onClick={() => { setNotice(''); setAdding(section); }}><Plus size={17} />Add {noun}</button></div>
        <div className="card-body"><div className="product-option-master-list">{loading ? <p role="status">Loading {title.toLowerCase()}…</p> : <CatalogList items={items} onDelete={remove} noun={noun} />}</div></div>
      </section>;
    })}</div>
    {adding && <ManagementDialog title={`Add ${adding.noun}`} busy={busy} onClose={closeAdd}><CatalogForm type={adding.type} onBusyChange={setBusy} onCancel={closeAdd} onAdded={async () => { await refresh(); setAdding(null); setNotice(`${adding.noun[0].toUpperCase()}${adding.noun.slice(1)} added.`); }} /></ManagementDialog>}
  </>;
}
