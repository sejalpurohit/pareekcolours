'use client';

import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { CatalogType } from '@shared/types';
import { catalogItemSchema } from '@shared/schemas/catalog';
import { addCatalogItem } from '@frontend/api-client/catalog';
import { errorMessage } from '@frontend/lib/errors';

export function CatalogForm({ type, onAdded, onCancel, onBusyChange }: { type: CatalogType; onAdded: () => void | Promise<void>; onCancel?: () => void; onBusyChange?: (busy: boolean) => void }) {
  const label = type === 'product' ? 'Product name' : type === 'shade' ? 'Shade name' : type === 'quality' ? 'Quality name' : 'Pack size';
  const id = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = catalogItemSchema.safeParse({ type, name });
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    setError(''); setBusy(true); onBusyChange?.(true);
    try { await addCatalogItem(parsed.data); setName(''); await onAdded(); }
    catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <form className={onCancel ? 'stack' : 'catalog-add-form'} onSubmit={submit} noValidate>
    <div className="field"><label htmlFor={id}>{label}</label><input id={id} className="input" value={name} maxLength={100} onChange={event => setName(event.target.value)} placeholder={type === 'product' ? 'e.g. Interior Emulsion' : type === 'shade' ? 'e.g. 8123 Ivory White' : type === 'quality' ? 'e.g. Premium' : 'e.g. 4 L'} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} disabled={busy} />{error && <p id={`${id}-error`} className="error-message" role="alert">{error}</p>}</div>
    <div className={onCancel ? 'form-actions' : undefined}>{onCancel && <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>}<button className={`btn ${type === 'pack_size' ? 'btn-secondary' : 'btn-primary'}`} type="submit" disabled={busy} aria-busy={busy}><Plus size={17} />{busy ? 'Adding…' : type === 'pack_size' ? 'Add size' : 'Add'}</button></div>
  </form>;
}
