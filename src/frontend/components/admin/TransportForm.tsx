'use client';
import { issuesToFieldErrors } from '@shared/validation';

import { useId, useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import type { TransportListItem } from '@shared/api-types';
import { createTransportSchema, updateTransportSchema } from '@shared/schemas/transport';
import { createTransport, updateTransport } from '@frontend/api-client/transports';
import { AccountStatusToggle } from './AccountStatusToggle';
import { errorMessage } from '@frontend/lib/errors';

export function TransportForm({ transport, disabled = false, onSaved, onBusyChange, onCancel }: {
  transport?: TransportListItem;
  disabled?: boolean;
  onSaved: (transport: TransportListItem) => void;
  onBusyChange?: (busy: boolean) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(transport?.name ?? '');
  const [contactPerson, setContactPerson] = useState(transport?.contactPerson ?? '');
  const [phone, setPhone] = useState(transport?.phone ?? '');
  const [isActive, setIsActive] = useState(transport?.isActive ?? true);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    const candidate = { name, contactPerson, phone, isActive };
    const parsed = transport ? updateTransportSchema.safeParse(candidate) : createTransportSchema.safeParse(candidate);
    if (!parsed.success) {
      setFields(issuesToFieldErrors(parsed.error.issues));
      return;
    }
    setFields({}); setError(''); setBusy(true); onBusyChange?.(true);
    try {
      const saved = transport ? await updateTransport(transport.id, updateTransportSchema.parse(candidate)) : await createTransport(createTransportSchema.parse(candidate));
      if (!transport) { setName(''); setContactPerson(''); setPhone(''); setIsActive(true); }
      onSaved(saved);
    } catch (caught) {
      setError(errorMessage(caught));
      if (caught && typeof caught === 'object' && 'fields' in caught) {
        const failure = caught as { fields?: Record<string, string> };
        if (failure.fields) setFields(failure.fields);
      }
    } finally { setBusy(false); onBusyChange?.(false); }
  }

  return <form className="transport-form" onSubmit={submit} noValidate>
    <div className="form-grid">
      <div className="field"><label htmlFor={`${id}-name`}>Transport name</label><input id={`${id}-name`} className="input" value={name} onChange={event => setName(event.target.value)} maxLength={100} disabled={busy || disabled} aria-required="true" aria-invalid={!!fields.name} aria-describedby={fields.name ? `${id}-name-error` : undefined} placeholder="e.g. Shree Roadways" />{fields.name && <p className="error-message" id={`${id}-name-error`}>{fields.name}</p>}</div>
      <div className="field"><label htmlFor={`${id}-contact`}>Contact person name <span className="muted">(optional)</span></label><input id={`${id}-contact`} className="input" value={contactPerson} onChange={event => setContactPerson(event.target.value)} maxLength={100} disabled={busy || disabled} aria-invalid={!!fields.contactPerson} aria-describedby={fields.contactPerson ? `${id}-contact-error` : undefined} autoComplete="name" />{fields.contactPerson && <p className="error-message" id={`${id}-contact-error`}>{fields.contactPerson}</p>}</div>
      <div className="field"><label htmlFor={`${id}-phone`}>Phone <span className="muted">(optional)</span></label><input id={`${id}-phone`} className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} maxLength={30} disabled={busy || disabled} aria-invalid={!!fields.phone} aria-describedby={fields.phone ? `${id}-phone-error` : `${id}-phone-hint`} placeholder="Phone number" />{fields.phone ? <p className="error-message" id={`${id}-phone-error`}>{fields.phone}</p> : <p className="field-hint" id={`${id}-phone-hint`}>Mobile or landline, including country or area code.</p>}</div>
      <div className="field"><span className="label">Status</span><AccountStatusToggle active={isActive} onChange={setIsActive} label="Transport status" disabled={busy || disabled} /></div>
    </div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="form-actions">{onCancel && <button className="btn btn-secondary" type="button" disabled={busy || disabled} onClick={onCancel}>Cancel</button>}<button className="btn btn-primary" type="submit" disabled={busy || disabled} aria-busy={busy}>{transport ? <Check size={17} /> : <Plus size={17} />}{busy ? 'Saving…' : transport ? 'Save changes' : 'Add transport'}</button></div>
  </form>;
}
