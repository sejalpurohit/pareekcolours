'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { UserListItem } from '@shared/api-types';

export function AssignedDealersSelect({ dealers, values, onChange, disabled = false, loading = false, error, onRetry }: {
  dealers: UserListItem[];
  values: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const available = dealers.filter(dealer => !dealer.deletedAt);
  const visible = available.filter(dealer => `${dealer.fullName} ${dealer.companyName ?? ''} ${dealer.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  const unavailable = values.filter(value => !available.some(dealer => dealer.id === value));
  const names = values.map(value => available.find(dealer => dealer.id === value)?.fullName ?? 'Unavailable dealer');
  const summary = names.length ? `${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}` : 'Choose dealers';

  useEffect(() => {
    if (!open || disabled) return;
    search.current?.focus();
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, disabled]);

  function toggle(dealerId: string) { onChange(values.includes(dealerId) ? values.filter(value => value !== dealerId) : [...values, dealerId]); }
  function close() { setOpen(false); setQuery(''); trigger.current?.focus(); }

  return <div className="field master-select" ref={root} onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
  }}>
    <span className="label" id={`${id}-label`}>Assigned dealers <span className="muted">(optional)</span></span>
    <button ref={trigger} type="button" className="input master-select-trigger" aria-label="Select assigned dealers" aria-expanded={open && !disabled} aria-controls={`${id}-options`} data-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} disabled={disabled} onClick={() => { setOpen(current => !current); setQuery(''); }} onKeyDown={event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); }
    }}><span className="master-select-selected">{loading ? 'Loading dealers…' : summary}</span><ChevronDown size={18} aria-hidden="true" /></button>
    {open && !disabled && <div className="master-select-panel" id={`${id}-options`} role="group" aria-labelledby={`${id}-label`}>
      <input ref={search} className="input" type="search" aria-label="Search assigned dealers" placeholder="Search name, company or email…" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
      <div className="master-select-toolbar"><span className="field-hint">{values.length} selected</span><button type="button" className="btn btn-ghost" disabled={!values.length} onClick={() => onChange([])} aria-label="Clear assigned dealers">Clear</button><button type="button" className="btn btn-ghost" onClick={close}>Done</button></div>
      <div className="master-select-options">
        {visible.map(dealer => <label className="master-select-option checkbox-label" key={dealer.id}><input type="checkbox" onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} checked={values.includes(dealer.id)} onChange={() => toggle(dealer.id)} /><span><strong>{dealer.fullName}{!dealer.isActive && ' (Inactive)'}</strong>{' '}<small className="assigned-dealer-detail">{[dealer.companyName, dealer.email].filter(Boolean).join(' · ')}</small></span></label>)}
        {!loading && !error && !visible.length && <p className="field-hint">{available.length ? 'No matching dealers.' : 'No dealers yet. Add dealers in the Dealers tab.'}</p>}
        {!loading && unavailable.map(value => <label className="master-select-option checkbox-label" key={value}><input type="checkbox" checked onChange={() => toggle(value)} /><span>Unavailable dealer — uncheck to remove</span></label>)}
      </div>
    </div>}
    {error && <p id={`${id}-error`} className="field-error" role="alert">{error}{onRetry && <button type="button" className="btn btn-ghost" disabled={loading || disabled} onClick={onRetry}>Retry loading dealers</button>}</p>}
    {!loading && !error && unavailable.length > 0 && <p className="field-hint">A previously assigned dealer is unavailable. Remove it before saving.</p>}
  </div>;
}
