'use client';

import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { UserForm } from '@frontend/components/admin/UserForm';
import { UserList } from '@frontend/components/admin/UserList';
import { ManagementDialog } from '@frontend/components/admin/ManagementDialog';

export default function UsersScreen({ role }: { role: 'dealer' | 'salesman' }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [count, setCount] = useState(0);
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const plural = role === 'dealer' ? 'dealers' : 'salesmen';
  return <>
    <header className="page-header"><div><h1 className="page-title">{role === 'dealer' ? 'Dealers' : 'Salesmen'}</h1><span className="badge">{count} {plural}</span></div><button className="btn btn-primary" type="button" disabled={busy} onClick={() => setAdding(true)}><UserPlus size={18} />Add {role}</button></header>
    {notice && <p className="notice" role="status">{notice}</p>}
    <section className="card"><div className="card-header"><h2>All {plural} <span className="count">{count}</span></h2></div><div className="card-body"><UserList role={role} refreshKey={refreshKey} onCount={setCount} /></div></section>
    {adding && <ManagementDialog title={`Add ${role}`} busy={busy} onClose={() => setAdding(false)}><UserForm role={role} onCancel={() => setAdding(false)} onBusyChange={setBusy} onSaved={() => {
      setAdding(false); setRefreshKey(value => value + 1);
      setNotice(`${role === 'dealer' ? 'Dealer' : 'Salesman'} added. Share their login details with them directly.`);
    }} /></ManagementDialog>}
  </>;
}
