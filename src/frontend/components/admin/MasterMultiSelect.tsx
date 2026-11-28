'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import type { CatalogItem } from '@shared/api-types';

const matches = (first: string, second: string) => first.toLowerCase() === second.toLowerCase();

export function MasterMultiSelect({ label, options, values, onChange, optional = false, disabled = false, error }: {
  label: string;
  options: CatalogItem[];
  values: string[];
  onChange: (values: string[]) => void;
  optional?: boolean;
  disabled?: boolean;
  error?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const active = options.filter(option => !option.deletedAt);
  const visible = active.filter(option => option.name.toLowerCase().includes(query.trim().toLowerCase()));
  const missing = values.filter(value => !active.some(option => matches(option.name, value)));
  const summary = values.length ? `${values.slice(0, 2).join(', ')}${values.length > 2 ? ` +${values.length - 2}` : ''}` : `Choose ${label.toLowerCase()}`;

  useEffect(() => {
    if (!open || disabled) return;
    search.current?.focus();
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, disabled]);

  function toggle(name: string) {
    onChange(values.some(value => matches(value, name)) ? values.filter(value => !matches(value, name)) : [...values, name]);
  }

  function close() { setOpen(false); setQuery(''); trigger.current?.focus(); }

  return <div className="field master-select" ref={root} onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
  }}>
    <span className="label" id={`${id}-label`}>{label}{optional && <span className="muted"> (optional)</span>}</span>
    <button ref={trigger} type="button" className="input master-select-trigger" aria-label={`Select ${label.toLowerCase()}`} aria-expanded={open && !disabled} aria-controls={`${id}-options`} data-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} disabled={disabled} onClick={() => { setOpen(current => !current); setQuery(''); }} onKeyDown={event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); }
    }}><span className="master-select-selected">{summary}</span><ChevronDown size={18} aria-hidden="true" /></button>
    {open && !disabled && <div className="master-select-panel" id={`${id}-options`} role="group" aria-labelledby={`${id}-label`}>
      <input ref={search} className="input" type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${label.toLowerCase()}…`} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
      <div className="master-select-toolbar"><span className="field-hint">{values.length} selected</span><button type="button" className="btn btn-ghost" disabled={!values.length} onClick={() => onChange([])} aria-label={`Clear ${label.toLowerCase()}`}>Clear</button><button type="button" className="btn btn-ghost" onClick={close}>Done</button></div>
      <div className="master-select-options">
        {visible.map(option => <label className="master-select-option checkbox-label" key={option.id}><input type="checkbox" checked={values.some(value => matches(value, option.name))} onChange={() => toggle(option.name)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} /><span>{option.name}</span></label>)}
        {!visible.length && <p className="field-hint">{active.length ? 'No matches found.' : 'No master options yet. Add them in the matching master tab.'}</p>}
      </div>
    </div>}
    {missing.length > 0 && <div className="master-select-unavailable">{missing.map(value => <div key={value}><span>{value} (unavailable)</span><button type="button" className="btn btn-ghost" disabled={disabled} aria-label={`Remove unavailable ${label.toLowerCase()}: ${value}`} onClick={() => onChange(values.filter(item => !matches(item, value)))}><X size={15} aria-hidden="true" />Remove</button></div>)}</div>}
    {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
  </div>;
}
