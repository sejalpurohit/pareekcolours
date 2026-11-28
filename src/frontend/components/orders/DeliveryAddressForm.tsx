'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { api } from '@frontend/api-client/client';
import { INDIA_STATES, type PincodeLookup } from '@shared/india-address';
import type { DeliveryAddress } from '@shared/types';

interface Props {
  value: DeliveryAddress;
  onChange: (patch: Partial<DeliveryAddress>) => void;
  fields: Record<string, string>;
  fieldPrefix?: string;
  heading?: string;
  description?: string;
  required?: boolean;
  disabled?: boolean;
}

type LookupStatus = 'idle' | 'loading' | 'found' | 'manual';

export function DeliveryAddressForm({ value, onChange, fields, fieldPrefix = 'deliveryAddress', heading = 'Final destination', description = 'Enter the address where this order should be delivered.', required = true, disabled = false }: Props) {
  const id = useId();
  const request = useRef<AbortController | null>(null);
  const disabledRef = useRef(disabled);
  const requestPincode = useRef<string | null>(null);
  const manualStatePincode = useRef<string | null>(null);
  const [lookup, setLookup] = useState<{ pincode: string; status: LookupStatus }>({ pincode: '', status: 'idle' });
  const lookupStatus = lookup.pincode === value.pincode && !disabled ? lookup.status : 'idle';

  useEffect(() => () => request.current?.abort(), []);

  useLayoutEffect(() => {
    disabledRef.current = disabled;
    if (disabled || (requestPincode.current !== null && value.pincode !== requestPincode.current)) request.current?.abort();
  }, [disabled, value.pincode]);

  async function changePincode(rawValue: string) {
    if (disabledRef.current) return;
    const pincode = rawValue.replace(/\D/g, '').slice(0, 6);
    request.current?.abort();
    manualStatePincode.current = null;
    onChange({ pincode, state: '' });
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      setLookup({ pincode, status: 'idle' });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    requestPincode.current = pincode;
    setLookup({ pincode, status: 'loading' });
    try {
      const result = await api<PincodeLookup>(`/api/address/pincode?pincode=${pincode}`, { signal: controller.signal });
      if (controller.signal.aborted || disabledRef.current) return;
      if (result.state && manualStatePincode.current !== pincode) onChange({ state: result.state });
      setLookup({ pincode, status: result.state ? 'found' : 'manual' });
    } catch {
      if (!controller.signal.aborted && !disabledRef.current) setLookup({ pincode, status: 'manual' });
    }
  }

  function fieldError(name: keyof DeliveryAddress) {
    const message = fields[`${fieldPrefix}.${name}`];
    return message ? <span id={`${id}-${name}-error`} className="field-error">{message}</span> : null;
  }

  function errorAttributes(name: keyof DeliveryAddress) {
    return {
      'aria-invalid': Boolean(fields[`${fieldPrefix}.${name}`]),
      'aria-describedby': fields[`${fieldPrefix}.${name}`] ? `${id}-${name}-error` : undefined,
    };
  }

  return <div className="stack" role="group" aria-labelledby={`${id}-heading`}>
    <div className="field"><h3 id={`${id}-heading`}>{heading}</h3><p className="field-hint">{description}</p></div>
    <div className="field">
      <label htmlFor={`${id}-line1`}>Address line 1</label>
      <input id={`${id}-line1`} className="input" autoComplete="address-line1" maxLength={200} required={required} disabled={disabled} value={value.line1} onChange={event => onChange({ line1: event.target.value })} {...errorAttributes('line1')} />
      {fieldError('line1')}
    </div>
    <div className="field">
      <label htmlFor={`${id}-line2`}>Address line 2 <span className="muted">(optional)</span></label>
      <input id={`${id}-line2`} className="input" autoComplete="address-line2" maxLength={200} disabled={disabled} value={value.line2} onChange={event => onChange({ line2: event.target.value })} {...errorAttributes('line2')} />
      {fieldError('line2')}
    </div>
    <div className="form-grid">
      <div className="field">
        <label htmlFor={`${id}-pincode`}>PIN code</label>
        <input id={`${id}-pincode`} className="input" autoComplete="postal-code" inputMode="numeric" maxLength={6} pattern="[1-9][0-9]{5}" required={required} disabled={disabled} value={value.pincode} onChange={event => { void changePincode(event.target.value); }} {...errorAttributes('pincode')} />
        {fieldError('pincode')}
      </div>
      <div className="field">
        <label htmlFor={`${id}-city`}>City / town</label>
        <input id={`${id}-city`} className="input" autoComplete="address-level2" maxLength={100} required={required} disabled={disabled} value={value.city} onChange={event => onChange({ city: event.target.value })} {...errorAttributes('city')} />
        {fieldError('city')}
      </div>
    </div>
    <div className="field">
      <label htmlFor={`${id}-state`}>State / Union Territory</label>
      <select id={`${id}-state`} className="select" autoComplete="address-level1" required={required} disabled={disabled} value={value.state} onChange={event => { manualStatePincode.current = value.pincode; onChange({ state: event.target.value }); }} {...errorAttributes('state')}>
        <option value="">Choose a state or union territory</option>
        {INDIA_STATES.map(state => <option key={state} value={state}>{state}</option>)}
      </select>
      {fieldError('state')}
      <p className="field-hint" role="status">{lookupStatus === 'loading' ? 'Looking up PIN code…' : lookupStatus === 'found' ? 'State found from the PIN code. Confirm your city / town and state.' : lookupStatus === 'manual' ? 'PIN lookup could not find a state. Enter your city / town and state manually.' : 'Enter a 6-digit PIN code to look up the state, or choose it manually.'}</p>
    </div>
  </div>;
}
