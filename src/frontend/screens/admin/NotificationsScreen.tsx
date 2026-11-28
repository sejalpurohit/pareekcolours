'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell, PackagePlus, RefreshCw, ArrowUpRight, CheckCheck } from 'lucide-react';
import { useNotifications } from '@frontend/hooks/useNotifications';
import { PageHeader, Button, Spinner, ErrorState, EmptyState } from '@frontend/components/ui';
import { STATUS_LABEL } from '@shared/order-status';
import { formatDateTime } from '@shared/format';
export default function NotificationsScreen() {
  const {inbox, loading, error, refresh, markAllSeen} = useNotifications();
  const [markError, setMarkError] = useState<unknown>(null);
  const [marking, setMarking] = useState(false);
  useEffect(() => { void markAllSeen().catch(setMarkError); }, [markAllSeen]);
  async function mark() { setMarking(true); setMarkError(null); try { await markAllSeen(); } catch (e) { setMarkError(e); } finally { setMarking(false); } }
  return <>
    <PageHeader title="Notifications" description="New orders and status updates." action={<Button loading={marking} onClick={mark}><CheckCheck size={17}/>Mark all as read</Button>}/>
    {markError != null && <ErrorState error={markError}/>}
    {loading ? <Spinner/> : error ? <ErrorState error={error} retry={() => void refresh()}/> : <section className="card">
      <div className="card-header"><div className="section-heading"><Bell size={18}/><h2>Recent activity</h2></div><span className="muted">Last 30 days</span></div>
      {!inbox?.items.length ? <EmptyState title="No notifications" description="New orders and status changes from the other admin will appear here."/> : <div className="notification-list">{inbox.items.map(item => <Link key={`${item.type}-${item.orderId}`} href={`/admin/orders/${item.orderId}`} className={`notification-row ${item.unread ? 'notification-unread' : ''}`}>
        <span className={`notification-icon ${item.type === 'new_order' ? 'notification-icon-new' : ''}`}>{item.type === 'new_order' ? <PackagePlus size={20}/> : <RefreshCw size={19}/>}</span>
        <div className="notification-copy"><p>{item.type === 'new_order' ? <>New order <strong>{item.orderId}</strong> from {item.actor.fullName} <span className="muted">({item.actor.role === 'dealer' ? 'Dealer' : 'Salesman'})</span></> : <><strong>{item.orderId}</strong> changed to <strong>{item.status ? STATUS_LABEL[item.status] : 'a new status'}</strong> by {item.actor.fullName} <span className="muted">(Admin)</span></>}</p><time dateTime={item.at}>{formatDateTime(item.at)}</time></div>
        <ArrowUpRight size={17} className="muted"/>
      </Link>)}</div>}
    </section>}
  </>;
}
