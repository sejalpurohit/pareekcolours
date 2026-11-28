'use client';

import { useId, useState } from 'react';
import { Search, Trash2, Package, SlidersHorizontal } from 'lucide-react';
import type { CatalogItem } from '@shared/api-types';
import { ManagementDialog } from './ManagementDialog';
import { errorMessage } from '@frontend/lib/errors';

export function CatalogList({ items, onDelete, onConfigure, searchable = true, noun = 'item' }: { items: CatalogItem[]; onDelete: (id: string) => Promise<void>; onConfigure?: (item: CatalogItem) => void; searchable?: boolean; noun?: string }) {
  const [search, setSearch] = useState('');
  const [removing, setRemoving] = useState<CatalogItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const searchId = useId();
  const plural = noun === 'quality' ? 'qualities' : `${noun}s`;
  const visible = items.filter(item => item.name.toLowerCase().includes(search.toLowerCase()));
  async function confirmDelete() {
    if (!removing) return;
    setBusy(true); setError('');
    try { await onDelete(removing.id); setRemoving(null); }
    catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); }
  }
  return <>
    {searchable && <div className="toolbar"><div className="search-field"><Search size={18} aria-hidden="true" /><label htmlFor={searchId} className="sr-only">Search {plural}</label><input id={searchId} className="input" type="search" placeholder={`Search ${plural}…`} value={search} onChange={event => setSearch(event.target.value)} /></div><span className="muted">{visible.length} {visible.length === 1 ? noun : plural}</span></div>}
    {visible.length === 0 ? <div className="empty-state"><Package size={32} /><h3>{search ? 'No matches found' : `No ${plural} yet`}</h3><p>{search ? 'Try another name.' : `Add a ${noun} above to get started.`}</p></div> : <ul className="catalog-list">{visible.map((item, index) => <li key={item.id} className="catalog-row"><span className="catalog-index">{String(index + 1).padStart(2, '0')}</span><span className="catalog-name">{item.name}</span>{onConfigure && <button type="button" className="icon-button" aria-label={`Configure ${item.name}`} title="Quality, shades and packing" onClick={() => onConfigure(item)}><SlidersHorizontal size={16} /></button>}<button type="button" className="icon-button" aria-label={`Delete ${item.name}`} onClick={() => { setRemoving(item); setError(''); }}><Trash2 size={16} /></button></li>)}</ul>}
    {removing && <ManagementDialog title={`Delete ${removing.name}?`} busy={busy} onClose={() => setRemoving(null)}><p>This {noun} will disappear from new orders. Existing orders stay unchanged.</p>{error && <p className="error-message" role="alert">{error}</p>}<div className="modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setRemoving(null)} disabled={busy}>Cancel</button><button className="btn btn-danger" type="button" onClick={confirmDelete} disabled={busy} aria-busy={busy}>{busy ? 'Deleting…' : 'Delete'}</button></div></ManagementDialog>}
  </>;
}
