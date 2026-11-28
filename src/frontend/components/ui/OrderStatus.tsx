import { Check } from 'lucide-react';
import type { OrderStatus } from '@shared/types';
import { ORDER_STATUSES, STATUS_LABEL, STATUS_TOKEN, TRACK_STATUSES } from '@shared/order-status';

export function StatusPill({ status }: { status: OrderStatus }) {
  return <span className={`pill pill--${STATUS_TOKEN[status]}`}>
    <span className="status-dot" />{STATUS_LABEL[status]}
  </span>;
}

export function StatusTrack({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') return <StatusPill status={status} />;
  const current = TRACK_STATUSES.indexOf(status);

  return <div className={`status-progress status-${STATUS_TOKEN[status]}`}>
    <div className="track" aria-label={`Order status: ${STATUS_LABEL[status]}`}>
      {TRACK_STATUSES.map((step, index) => <span key={step} className={`track-step ${index < current ? 'done' : index === current ? 'current' : 'todo'}`}>
        <span className="track-dot">{index < current && <Check size={8} />}</span>
        {index < 5 && <span className="track-line" />}
      </span>)}
    </div>
    <span className="track-label">{STATUS_LABEL[status]}</span>
  </div>;
}

type PipelineBarProps = {
  counts: Record<OrderStatus, number>;
  active?: string;
  onSelect: (status: string) => void;
};

export function PipelineBar({ counts, active = '', onSelect }: PipelineBarProps) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return <section className="pipeline-card" aria-label="Orders by status">
    <div className="pipeline-caption"><span>Order overview</span><span>{total} orders in total</span></div>
    <svg
      viewBox="0 0 1000 12"
      preserveAspectRatio="none"
      className="pipeline"
      role="img"
      aria-label={ORDER_STATUSES.map(status => `${STATUS_LABEL[status]} ${counts[status]}`).join(', ')}
    >
      {ORDER_STATUSES.map(status => {
        const width = total ? counts[status] / total * 1000 : 0;
        const x = ORDER_STATUSES.slice(0, ORDER_STATUSES.indexOf(status)).reduce((sum, key) => sum + (total ? counts[key] / total * 1000 : 0), 0);
        return <rect key={status} x={x} y="0" width={Math.max(0, width - 2)} height="12" rx="2" className={`pipeline-${STATUS_TOKEN[status]}`} />;
      })}
      {!total && <rect width="1000" height="12" className="pipeline-empty" rx="3" />}
    </svg>
    <div className="pipeline-labels">
      <button className={active === '' ? 'active' : ''} onClick={() => onSelect('')}>All <b>{total}</b></button>
      {ORDER_STATUSES.map(status => <button key={status} className={`${active === status ? 'active' : ''} status-${STATUS_TOKEN[status]}`} onClick={() => onSelect(status)}>
        <span className="status-dot" />{STATUS_LABEL[status]} <b>{counts[status]}</b>
      </button>)}
    </div>
  </section>;
}
