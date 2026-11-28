import Link from 'next/link';
import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  href?: string;
  block?: boolean;
};

export function Button({ variant = 'secondary', loading = false, children, href, block = false, ...props }: ButtonProps) {
  const className = `btn btn-${variant} ${block ? 'btn-block' : ''} ${props.className || ''}`;
  if (href) return <Link href={href} className={className}>{children}</Link>;

  return <button {...props} className={className} disabled={props.disabled || loading}>
    {loading && <LoaderCircle size={17} className="spin" />}
    {children}
  </button>;
}
