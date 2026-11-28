import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

type PageHeaderProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  action?: ReactNode;
  back?: { href: string; label: string };
};

export function PageHeader({ title, description, eyebrow, action, back }: PageHeaderProps) {
  return <>
    {back && <Link className="back-link" href={back.href}><ArrowLeft size={16} />{back.label}</Link>}
    <header className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </header>
  </>;
}
