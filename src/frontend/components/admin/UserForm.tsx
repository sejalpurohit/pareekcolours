'use client';
import { issuesToFieldErrors } from '@shared/validation';

import { useEffect, useId, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Plus, Check } from 'lucide-react';
import type { UserListItem } from '@shared/api-types';
import type { DeliveryAddress } from '@shared/types';
import { createUserSchema, updateUserSchema } from '@shared/schemas/user';
import { createUser, listUsers, updateUser } from '@frontend/api-client/users';
import { DeliveryAddressForm } from '@frontend/components/orders/DeliveryAddressForm';
import { AccountStatusToggle } from './AccountStatusToggle';
import { AssignedDealersSelect } from './AssignedDealersSelect';
import { errorMessage } from '@frontend/lib/errors';
import { newDeliveryAddress } from '@frontend/lib/address';

export function UserForm({ role, user, onSaved, onBusyChange, onProfileSaved, onCancel }: { role: 'dealer' | 'salesman'; user?: UserListItem; onSaved: () => void; onBusyChange?: (busy: boolean) => void; onProfileSaved?: () => void; onCancel?: () => void }) {
  const id = useId();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [companyName, setCompanyName] = useState(user?.companyName ?? '');
  const [gstNumber, setGstNumber] = useState(user?.gstNumber ?? '');
  const [employeeCode, setEmployeeCode] = useState(user?.employeeCode ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [mobileNumber, setMobileNumber] = useState(user?.mobileNumber ?? '');
  const [address, setAddress] = useState<DeliveryAddress>(user?.address ?? newDeliveryAddress());
  const [joiningDate, setJoiningDate] = useState(user?.joiningDate ?? '');
  const [assignedDealerIds, setAssignedDealerIds] = useState(user?.assignedDealerIds ?? []);
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const [password, setPassword] = useState('');
  const [dealers, setDealers] = useState<UserListItem[]>([]);
  const [dealersLoading, setDealersLoading] = useState(role === 'salesman');
  const [dealersError, setDealersError] = useState('');
  const [dealersRevision, setDealersRevision] = useState(0);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hasAddress = [address.line1, address.line2, address.pincode, address.city, address.state].some(value => value.trim());

  useEffect(() => {
    if (role !== 'salesman') return;
    let cancelled = false;
    listUsers('dealer').then(result => {
      if (!cancelled) { setDealers(result.filter(dealer => !dealer.deletedAt)); setDealersError(''); }
    }).catch(caught => { if (!cancelled) setDealersError(errorMessage(caught)); })
      .finally(() => { if (!cancelled) setDealersLoading(false); });
    return () => { cancelled = true; };
  }, [role, dealersRevision]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidate = {
      fullName, email, mobileNumber, address: hasAddress ? address : null, isActive,
      ...(role === 'dealer' ? { companyName, gstNumber } : { employeeCode, joiningDate, assignedDealerIds }),
      ...(!user || password ? { password } : {}),
      ...(!user ? { role } : {}),
    };
    const parsed = user ? updateUserSchema.safeParse(candidate) : createUserSchema.safeParse(candidate);
    if (!parsed.success) {
      setFields(issuesToFieldErrors(parsed.error.issues));
      return;
    }
    setFields({}); setError(''); setBusy(true); onBusyChange?.(true);
    try {
      if (user) await updateUser(user.id, updateUserSchema.parse(candidate));
      else await createUser(createUserSchema.parse(candidate));
      if (!user) {
        setFullName(''); setCompanyName(''); setGstNumber(''); setEmployeeCode(''); setEmail(''); setMobileNumber(''); setAddress(newDeliveryAddress()); setJoiningDate(''); setAssignedDealerIds([]); setPassword(''); setIsActive(true);
      }
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught));
      if (caught && typeof caught === 'object') {
        const failure = caught as { code?: string; fields?: Record<string, string> };
        if (failure.fields) setFields(failure.fields);
        if (failure.code === 'password_update_failed') onProfileSaved?.();
      }
    }
    finally { setBusy(false); onBusyChange?.(false); }
  }

  function input(name: string, label: string, value: string, onChange: (value: string) => void, attributes: InputHTMLAttributes<HTMLInputElement> = {}, optional = true) {
    return <div className="field"><label htmlFor={`${id}-${name}`}>{label}{optional && <span className="muted"> (optional)</span>}</label><input id={`${id}-${name}`} className="input" value={value} onChange={event => onChange(event.target.value)} disabled={busy} aria-required={!optional} aria-invalid={!!fields[name]} aria-describedby={fields[name] ? `${id}-${name}-error` : undefined} {...attributes} />{fields[name] && <p className="error-message" id={`${id}-${name}-error`}>{fields[name]}</p>}</div>;
  }

  return <form className="user-profile-form" onSubmit={submit} noValidate>
    <div className="form-grid">
      {input('fullName', 'Name', fullName, setFullName, { maxLength: 100, autoComplete: 'name', placeholder: 'e.g. Ramesh Patel' }, false)}
      {role === 'dealer' ? <>
        {input('companyName', 'Company name', companyName, setCompanyName, { maxLength: 200, autoComplete: 'organization' })}
        {input('gstNumber', 'GST number', gstNumber, value => setGstNumber(value.toUpperCase()), { maxLength: 15, autoCapitalize: 'characters', spellCheck: false })}
      </> : input('employeeCode', 'Employee code', employeeCode, setEmployeeCode, { maxLength: 50 })}
      {input('email', 'Email address', email, setEmail, { type: 'email', autoComplete: 'email', maxLength: 254, placeholder: 'name@example.com' }, false)}
      {input('mobileNumber', 'Mobile number', mobileNumber, value => setMobileNumber(value.replace(/\D/g, '').slice(0, 10)), { type: 'tel', inputMode: 'numeric', autoComplete: 'tel-national', maxLength: 10, placeholder: '10-digit mobile number' })}
      <div className="profile-full-width profile-address">
        <DeliveryAddressForm value={address} onChange={patch => setAddress(current => ({ ...current, ...patch }))} fields={fields} fieldPrefix="address" heading="Address (optional)" description="Use the account’s address in India." required={hasAddress} disabled={busy} />
        {fields.address && <p className="error-message">{fields.address}</p>}
      </div>
      {role === 'salesman' && <>
        {input('joiningDate', 'Joining date', joiningDate, setJoiningDate, { type: 'date' })}
        <AssignedDealersSelect dealers={dealers} values={assignedDealerIds} onChange={setAssignedDealerIds} loading={dealersLoading} error={fields.assignedDealerIds ?? dealersError} disabled={busy} onRetry={dealersError ? () => { setDealersLoading(true); setDealersRevision(value => value + 1); } : undefined} />
      </>}
      <div className="field"><label htmlFor={`${id}-password`}>Password{user && <span className="muted"> (optional)</span>}</label><input id={`${id}-password`} className="input" value={password} onChange={event => setPassword(event.target.value)} placeholder={user ? 'Leave blank to keep the current password' : 'At least 8 characters'} type="password" autoComplete="new-password" disabled={busy} aria-required={!user} aria-invalid={!!fields.password} aria-describedby={fields.password ? `${id}-password-error` : `${id}-password-hint`} />{fields.password ? <p className="error-message" id={`${id}-password-error`}>{fields.password}</p> : <p className="field-hint" id={`${id}-password-hint`}>{user ? 'Leave blank to keep the current password.' : `Share this password with the ${role} directly.`}</p>}</div>
      <div className="field"><span className="label">Account status</span><AccountStatusToggle active={isActive} onChange={setIsActive} disabled={busy} /><p className="field-hint">{isActive ? 'This account can log in.' : 'This account cannot log in until reactivated.'}</p></div>
    </div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="form-actions">{onCancel && <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>}<button className="btn btn-primary" type="submit" disabled={busy || (role === 'salesman' && dealersLoading)} aria-busy={busy}>{user ? <Check size={17} /> : <Plus size={17} />}{busy ? 'Saving…' : user ? 'Save changes' : `Add ${role}`}</button></div>
  </form>;
}
