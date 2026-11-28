import { LoaderCircle, PackageOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';

type EmptyStateProps = {
  title?: string;
  description?: string;
  action?: ReactNode;
};

export function EmptyState({ title = 'Nothing here yet', description, action }: EmptyStateProps) {
  return <div className="empty-state">
    <span className="empty-icon"><PackageOpen size={28} strokeWidth={1.4} /></span>
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    {action}
  </div>;
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return <div className="loading" role="status"><LoaderCircle size={22} className="spin" />{label}</div>;
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="error-message" role="alert">
    <p>{error instanceof Error ? error.message : 'Something went wrong. Please try again.'}</p>
    {retry && <Button onClick={retry}>Try again</Button>}
  </div>;
}
