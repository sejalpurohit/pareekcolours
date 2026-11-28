import type { ReactNode } from 'react';

type FieldProps = {
  label: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
};

export function Field({ label, error, children, htmlFor }: FieldProps) {
  return <div className="field">
    <label htmlFor={htmlFor}>{label}</label>
    {children}
    {error && <p className="field-error" role="alert">{error}</p>}
  </div>;
}
