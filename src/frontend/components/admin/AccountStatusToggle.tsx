'use client';

export function AccountStatusToggle({ active, onChange, label = 'Account status', disabled = false, busy = false }: {
  active: boolean;
  onChange: (active: boolean) => void;
  label?: string;
  disabled?: boolean;
  busy?: boolean;
}) {
  return <button type="button" role="switch" className="account-status-toggle" aria-label={label} aria-checked={active} aria-busy={busy} disabled={disabled || busy} onClick={() => onChange(!active)}>
    <span className="account-status-track" aria-hidden="true"><span /></span>
    <span>{busy ? 'Saving…' : active ? 'Active' : 'Inactive'}</span>
  </button>;
}
