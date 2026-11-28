'use client';

import { useEffect, useId, useState } from 'react';
import { Pencil, Plus, RotateCw, Search, Trash2, Truck } from 'lucide-react';
import type { TransportListItem } from '@shared/api-types';
import { deleteTransport, listTransports, updateTransport } from '@frontend/api-client/transports';
import { AccountStatusToggle } from '@frontend/components/admin/AccountStatusToggle';
import { ManagementDialog } from '@frontend/components/admin/ManagementDialog';
import { errorMessage } from '@frontend/lib/errors';
import { TransportForm } from '@frontend/components/admin/TransportForm';

type TransportAction = { kind: 'edit' | 'delete'; transport: TransportListItem };

function phoneHref(phone: string): string {
  return `tel:${phone.trim().startsWith('+') ? '+' : ''}${phone.replace(/\D/g, '')}`;
}

export default function TransportsScreen() {
  const id = useId();
  const [transports, setTransports] = useState<TransportListItem[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [revision, setRevision] = useState(0);
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [action, setAction] = useState<TransportAction | null>(null);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const loading = loadedRevision !== revision;
  const disabled = busy || loading;

  useEffect(() => {
    let cancelled = false;
    listTransports().then(result => {
      if (!cancelled) { setTransports(result.filter(transport => !transport.deletedAt)); setError(''); }
    }).catch(caught => { if (!cancelled) setError(errorMessage(caught)); })
      .finally(() => { if (!cancelled) setLoadedRevision(revision); });
    return () => { cancelled = true; };
  }, [revision]);

  const visible = transports.filter(transport => (status === 'all' || (status === 'active' ? transport.isActive : !transport.isActive)) && `${transport.name} ${transport.contactPerson ?? ''} ${transport.phone ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));

  function save(transport: TransportListItem, created = false) {
    setTransports(current => [...current.filter(item => item.id !== transport.id), transport].sort((a, b) => a.name.localeCompare(b.name)));
    setAdding(false); setAction(null); setError('');
    setNotice(`${transport.name} ${created ? 'added' : 'updated'}.${created && !transport.isActive ? ' This transport is inactive.' : ''}`);
  }

  function openAction(next: TransportAction) { setAction(next); setActionError(''); setNotice(''); }

  async function changeStatus(transport: TransportListItem, isActive: boolean) {
    if (disabled) return;
    setBusy(true); setStatusBusyId(transport.id); setError(''); setNotice('');
    try {
      const updated = await updateTransport(transport.id, { isActive });
      setTransports(current => current.map(item => item.id === transport.id ? updated : item));
      setNotice(`${transport.name} is now ${isActive ? 'active' : 'inactive'}.`);
    } catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); setStatusBusyId(null); }
  }

  async function confirmDelete() {
    if (!action || disabled) return;
    setBusy(true); setActionError('');
    try {
      await deleteTransport(action.transport.id);
      setTransports(current => current.filter(transport => transport.id !== action.transport.id));
      setNotice(`${action.transport.name} deleted.`); setAction(null);
    } catch (caught) { setActionError(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  function actions(transport: TransportListItem) {
    return <div className="user-actions"><button className="icon-button" type="button" disabled={disabled} aria-label={`Edit ${transport.name}`} title="Edit" onClick={() => openAction({ kind: 'edit', transport })}><Pencil size={16} /></button><button className="icon-button" type="button" disabled={disabled} aria-label={`Delete ${transport.name}`} title="Delete" onClick={() => openAction({ kind: 'delete', transport })}><Trash2 size={16} /></button></div>;
  }

  function statusToggle(transport: TransportListItem) {
    return <AccountStatusToggle active={transport.isActive} onChange={active => { void changeStatus(transport, active); }} label={`Status for ${transport.name}`} disabled={disabled} busy={statusBusyId === transport.id} />;
  }

  return <>
    <header className="page-header"><div><h1 className="page-title">Transport</h1><span className="badge">{transports.length} transports</span></div><button className="btn btn-primary" type="button" disabled={disabled} onClick={() => setAdding(true)}><Plus size={18} />Add transport</button></header>
    <section className="card"><div className="card-header"><h2>Transport directory <span className="count">{transports.length}</span></h2></div><div className="card-body">
      <div className="toolbar users-toolbar"><div className="search-field"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor={`${id}-search`}>Search transports</label><input id={`${id}-search`} className="input" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, contact or phone…" /></div><label className="sr-only" htmlFor={`${id}-status`}>Transport status filter</label><select id={`${id}-status`} className="select user-status-filter" value={status} onChange={event => setStatus(event.target.value as typeof status)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select><span className="muted">{visible.length} transports</span></div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <div className="error-message" role="alert">{error}<button className="btn btn-ghost" type="button" disabled={disabled} onClick={() => setRevision(value => value + 1)}><RotateCw size={16} />Retry</button></div>}
      {loading ? <p role="status">Loading transports…</p> : visible.length === 0 ? <div className="empty-state"><Truck size={32} /><h3>{search ? 'No matches found' : `No ${status === 'all' ? '' : `${status} `}transports`}</h3><p>{search ? 'Try another name, contact or phone number.' : transports.length ? 'Choose another status to see more transports.' : 'Add a transport above.'}</p></div> : <>
        <div className="table-wrap users-table"><table className="data-table"><thead><tr><th>Transport name</th><th>Contact person</th><th>Phone</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{visible.map(transport => <tr key={transport.id}><td><strong>{transport.name}</strong></td><td>{transport.contactPerson || '—'}</td><td>{transport.phone ? <a href={phoneHref(transport.phone)}>{transport.phone}</a> : '—'}</td><td>{statusToggle(transport)}</td><td>{actions(transport)}</td></tr>)}</tbody></table></div>
        <div className="user-mobile-list">{visible.map(transport => <article className="user-mobile-card" key={transport.id}><div className="user-mobile-heading"><div className="person-cell"><span className="avatar" aria-hidden="true"><Truck size={18} /></span><div><strong>{transport.name}</strong></div></div>{actions(transport)}</div>{transport.contactPerson && <p className="muted">{transport.contactPerson}</p>}<div className="user-mobile-footer">{statusToggle(transport)}{transport.phone && <a className="order-count-link" href={phoneHref(transport.phone)}>{transport.phone}</a>}</div></article>)}</div>
      </>}
    </div></section>
    {adding && <ManagementDialog title="Add transport" busy={busy} onClose={() => setAdding(false)}><TransportForm disabled={loading} onSaved={transport => save(transport, true)} onBusyChange={setBusy} onCancel={() => setAdding(false)} /></ManagementDialog>}
    {action?.kind === 'edit' && <ManagementDialog title={`Edit ${action.transport.name}`} busy={busy} onClose={() => setAction(null)}><TransportForm transport={action.transport} onSaved={transport => save(transport)} onBusyChange={setBusy} /></ManagementDialog>}
    {action?.kind === 'delete' && <ManagementDialog title={`Delete ${action.transport.name}?`} busy={busy} onClose={() => setAction(null)}><p>This transport will be removed from the list.</p>{actionError && <p className="error-message" role="alert">{actionError}</p>}<div className="modal-actions"><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setAction(null)}>Cancel</button><button className="btn btn-danger" type="button" disabled={busy} aria-busy={busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Delete'}</button></div></ManagementDialog>}
  </>;
}
