'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { KeyRound, Pencil, Search, Trash2, Users, RotateCw } from 'lucide-react';
import type { UserListItem } from '@shared/api-types';
import { resetPasswordSchema } from '@shared/schemas/user';
import { deleteUser, listUsers, resetUserPassword, updateUser } from '@frontend/api-client/users';
import { ManagementDialog } from './ManagementDialog';
import { errorMessage } from '@frontend/lib/errors';
import { UserForm } from './UserForm';
import { AccountStatusToggle } from './AccountStatusToggle';

type UserAction = { kind: 'edit' | 'reset' | 'delete'; user: UserListItem };

function UserActions({ user, onAction, disabled = false }: { user: UserListItem; onAction: (action: UserAction) => void; disabled?: boolean }) {
  return <div className="user-actions"><button className="icon-button" type="button" disabled={disabled} aria-label={`Edit ${user.fullName}`} title="Edit" onClick={() => onAction({ kind: 'edit', user })}><Pencil size={16} /></button><button className="icon-button" type="button" disabled={disabled} aria-label={`Reset password for ${user.fullName}`} title="Reset password" onClick={() => onAction({ kind: 'reset', user })}><KeyRound size={16} /></button><button className="icon-button" type="button" disabled={disabled} aria-label={`Delete ${user.fullName}`} title="Delete" onClick={() => onAction({ kind: 'delete', user })}><Trash2 size={16} /></button></div>;
}

function UserAvatar({ name }: { name: string }) { return <span className="avatar" aria-hidden="true">{name.trim().split(/\s+/).map(word => word[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()}</span>; }

export function UserList({ role, refreshKey = 0, onCount }: { role: 'dealer' | 'salesman'; refreshKey?: number; onCount?: (count: number) => void }) {
  const searchId = useId();
  const statusVersion = useRef(0);
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>(role === 'salesman' ? 'active' : 'all');
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<UserAction | null>(null);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    const version = statusVersion.current;
    listUsers(role).then(result => {
      if (cancelled) return;
      // A refresh can overlap a status change from either direction. Read again
      // instead of replacing the confirmed status with an older response.
      if (version !== statusVersion.current) { setRevision(value => value + 1); return; }
      const active = result.filter(user => !user.deletedAt);
      setUsers(active); onCount?.(active.length); setError('');
    }).catch(caught => { if (!cancelled) setError(errorMessage(caught)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [role, refreshKey, revision, onCount]);

  const visible = users.filter(user => (status === 'all' || (status === 'active' ? user.isActive !== false : user.isActive === false)) && `${user.fullName} ${user.email} ${user.companyName ?? ''} ${user.employeeCode ?? ''} ${user.mobileNumber ?? ''} ${user.details ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  function profileDetails(user: UserListItem) {
    const profile = role === 'dealer' ? user.companyName : user.employeeCode;
    const assignments = role === 'salesman' && user.assignedDealerIds?.length ? `${user.assignedDealerIds.length} assigned ${user.assignedDealerIds.length === 1 ? 'dealer' : 'dealers'}` : null;
    return [profile || user.details, user.mobileNumber, assignments].filter(Boolean).join(' · ');
  }
  async function changeStatus(user: UserListItem, isActive: boolean) {
    statusVersion.current += 1;
    setStatusBusyId(user.id); setError(''); setNotice('');
    try {
      const updated = await updateUser(user.id, { isActive });
      setUsers(current => current.map(item => item.id === user.id ? updated : item));
      setNotice(`${user.fullName} is now ${isActive ? 'active' : 'inactive'}.`);
    } catch (caught) { setError(errorMessage(caught)); }
    finally { statusVersion.current += 1; setStatusBusyId(null); }
  }
  function statusToggle(user: UserListItem) {
    return <AccountStatusToggle active={user.isActive !== false} onChange={active => { void changeStatus(user, active); }} label={`Account status for ${user.fullName}`} busy={statusBusyId === user.id} disabled={statusBusyId !== null || busy || loading} />;
  }
  function openAction(next: UserAction) { setAction(next); setActionError(''); setPassword(''); setNotice(''); }
  function finish(message: string) { setNotice(message); setAction(null); setRevision(value => value + 1); }
  async function confirmDelete() {
    if (!action) return;
    setBusy(true); setActionError('');
    try { await deleteUser(action.user.id); finish(`${action.user.fullName} has been deleted.`); }
    catch (caught) { setActionError(errorMessage(caught)); }
    finally { setBusy(false); }
  }
  async function confirmReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const parsed = resetPasswordSchema.safeParse({ newPassword: password });
    if (!parsed.success) { setActionError(parsed.error.issues[0].message); return; }
    setBusy(true); setActionError('');
    try { await resetUserPassword(action.user.id, parsed.data.newPassword); finish('Password reset. Share the new password with this person directly.'); }
    catch (caught) { setActionError(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  return <>
    <div className="toolbar users-toolbar"><div className="search-field"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor={searchId}>Search {role === 'dealer' ? 'dealers' : 'salesmen'}</label><input id={searchId} className="input" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, email or profile…" /></div><label className="sr-only" htmlFor={`${searchId}-status`}>Account status filter</label><select id={`${searchId}-status`} className="select user-status-filter" value={status} onChange={event => setStatus(event.target.value as typeof status)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All accounts</option></select><span className="muted">{visible.length} {role === 'dealer' ? 'dealers' : 'salesmen'}</span></div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <div className="error-message" role="alert">{error}<button className="btn btn-ghost" type="button" onClick={() => setRevision(value => value + 1)}><RotateCw size={16} />Retry</button></div>}
    {loading ? <p role="status">Loading {role === 'dealer' ? 'dealers' : 'salesmen'}…</p> : visible.length === 0 ? <div className="empty-state"><Users size={32} /><h3>{search ? 'No matches found' : `No ${status === 'all' ? '' : `${status} `}${role === 'dealer' ? 'dealers' : 'salesmen'}`}</h3><p>{search ? 'Try another name, email or profile detail.' : users.length ? 'Choose another account status to see more accounts.' : `Add your first ${role} above.`}</p></div> : <>
      <div className="table-wrap users-table"><table className="data-table"><thead><tr><th>Name</th><th>Email</th><th>Details</th><th>Orders</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{visible.map(user => <tr key={user.id}><td><div className="person-cell"><UserAvatar name={user.fullName} /><strong>{user.fullName}</strong></div></td><td>{user.email}</td><td className="muted">{profileDetails(user) || '—'}</td><td><Link className="order-count-link" href={`/admin/orders?placedBy=${encodeURIComponent(user.id)}`}>{user.orderCount}</Link></td><td>{statusToggle(user)}</td><td><UserActions user={user} onAction={openAction} disabled={statusBusyId !== null || busy} /></td></tr>)}</tbody></table></div>
      <div className="user-mobile-list">{visible.map(user => <article className="user-mobile-card" key={user.id}><div className="user-mobile-heading"><div className="person-cell"><UserAvatar name={user.fullName} /><div><strong>{user.fullName}</strong><p className="muted">{user.email}</p></div></div><UserActions user={user} onAction={openAction} disabled={statusBusyId !== null || busy} /></div>{profileDetails(user) && <p className="muted">{profileDetails(user)}</p>}<div className="user-mobile-footer">{statusToggle(user)}<Link className="order-count-link" href={`/admin/orders?placedBy=${encodeURIComponent(user.id)}`}>{user.orderCount} orders →</Link></div></article>)}</div>
    </>}
    {action?.kind === 'edit' && <ManagementDialog title={`Edit ${action.user.fullName}`} busy={busy} onClose={() => setAction(null)}><UserForm role={role} user={action.user} onSaved={() => finish('Details updated.')} onBusyChange={setBusy} onProfileSaved={() => setRevision(value => value + 1)} /></ManagementDialog>}
    {action?.kind === 'delete' && <ManagementDialog title={`Delete ${action.user.fullName}?`} busy={busy} onClose={() => setAction(null)}><p>They will not be able to log in. Their orders stay.</p>{actionError && <p className="error-message" role="alert">{actionError}</p>}<div className="modal-actions"><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setAction(null)}>Cancel</button><button className="btn btn-danger" type="button" disabled={busy} aria-busy={busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Delete'}</button></div></ManagementDialog>}
    {action?.kind === 'reset' && <ManagementDialog title={`Reset password for ${action.user.fullName}`} busy={busy} onClose={() => setAction(null)}><form onSubmit={confirmReset} noValidate><p>Set a new password, then share it with this person directly.</p><div className="field"><label htmlFor={`${searchId}-new-password`}>New password</label><input id={`${searchId}-new-password`} className="input" type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy} placeholder="At least 8 characters" aria-invalid={!!actionError} aria-describedby={actionError ? `${searchId}-reset-error` : undefined} /></div>{actionError && <p id={`${searchId}-reset-error`} className="error-message" role="alert">{actionError}</p>}<div className="modal-actions"><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setAction(null)}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Resetting…' : 'Reset password'}</button></div></form></ManagementDialog>}
  </>;
}
