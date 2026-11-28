'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Download, MessageCircle, ShieldCheck, Save, Smartphone, CheckCircle2, Clock3 } from 'lucide-react';
import { getSettings, updateSettings } from '@frontend/api-client/settings';
import { apiDownload } from '@frontend/api-client/client';
import { PageHeader, Button, Spinner, ErrorState, Field } from '@frontend/components/ui';
import { useNow } from '@frontend/hooks/useNow';
import { useToast } from '@frontend/providers/AppProviders';
import { enablePush, disablePush, currentPushSubscription, supportsPush } from '@frontend/pwa/enablePush';
import type { SettingsView } from '@shared/api-types';
import type { WhatsAppMode } from '@shared/types';
import { formatDateTime } from '@shared/format';
function SettingsForm({settings}: {settings: SettingsView}) {
  const client = useQueryClient(); const toast = useToast(); const now = useNow();
  const [mode, setMode] = useState<WhatsAppMode>(settings.whatsappMode);
  const [number, setNumber] = useState(settings.adminWhatsappNumber ?? '');
  const [optedIn, setOptedIn] = useState(settings.adminOptedIn);
  const [saving, setSaving] = useState(false); const [error, setError] = useState<unknown>(null);
  const open = settings.windowOpenUntil && new Date(settings.windowOpenUntil).getTime() > now;
  async function save(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(null);
    try { const result = await updateSettings({whatsappMode: mode, adminWhatsappNumber: number || null, adminOptedIn: optedIn}); client.setQueryData(['settings'], result); setNumber(result.adminWhatsappNumber ?? ''); toast('Settings saved'); }
    catch (e) { setError(e); } finally { setSaving(false); }
  }
  return <section className="card settings-card">
    <div className="card-header"><div className="section-heading"><MessageCircle size={20}/><div><h2>WhatsApp alerts</h2></div></div><span className={`badge ${open ? 'badge-success' : ''}`}>{open ? <CheckCircle2 size={13}/> : <Clock3 size={13}/>} {open ? 'Window open' : 'Window closed'}</span></div>
    <div className="card-body"><form onSubmit={save}>
      <fieldset className="settings-modes"><legend>Alert mode</legend>{([{value:'off',label:'Off',description:'No WhatsApp messages'},{value:'free_only',label:'Free only',description:'Send “hi” once a day'},{value:'always',label:'Always (paid)',description:'Includes paid templates'}] as const).map(option => <label key={option.value} className={`mode-option ${mode === option.value ? 'selected' : ''}`}><input type="radio" name="whatsapp-mode" value={option.value} checked={mode === option.value} onChange={() => setMode(option.value)}/><span><strong>{option.label}</strong><small>{option.description}</small></span></label>)}</fieldset>
      {mode === 'always' && <div className="notice notice-warning"><strong>Paid messages are enabled in this mode.</strong><p>Meta charges for template messages outside the free window or allowance. An approved template and a payment method are required.</p></div>}
      <div className="form-grid"><Field label="Admin WhatsApp number" htmlFor="admin-whatsapp"><input className="input" id="admin-whatsapp" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={number} onChange={event => { setNumber(event.target.value); setOptedIn(false); }}/><span className="field-hint">The Indian mobile number that receives order alerts.</span></Field><div className="consent-field"><label className="checkbox-label"><input type="checkbox" checked={optedIn} onChange={event => setOptedIn(event.target.checked)}/><span>Admin agreed to receive WhatsApp alerts</span></label></div></div>
      {error != null && <ErrorState error={error}/>}
      <div className="form-actions"><Button type="submit" variant="primary" loading={saving}><Save size={17}/>Save settings</Button></div>
    </form>
    <div className="settings-health"><h3>Alert health</h3><dl className="health-grid">
      <div><dt>Last “hi” received</dt><dd>{settings.lastAdminHiAt ? formatDateTime(settings.lastAdminHiAt) : 'Not received yet'}</dd></div>
      <div><dt>Window open until</dt><dd>{settings.windowOpenUntil ? formatDateTime(settings.windowOpenUntil) : 'Send “hi” to open'}</dd></div>
      <div><dt>Alerts waiting</dt><dd>{settings.waitingCount}</dd></div>
      <div><dt>Free messages this month</dt><dd>{settings.freeMessagesThisMonth} <span className="muted">/ 1,000</span></dd></div>
    </dl>{settings.lastFailure && <div className="error-message"><strong>Last failed alert · {settings.lastFailure.orderId}</strong><p>{settings.lastFailure.error}</p></div>}
    <p className="field-hint">In Free only mode, send “hi” to the company’s WhatsApp number each day. Waiting alerts are combined when the window opens.</p></div></div>
  </section>;
}
function PhoneNotifications() {
  const toast = useToast(); const [enabled, setEnabled] = useState(false); const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  useEffect(() => { void Promise.resolve().then(() => { setSupported(supportsPush()); return currentPushSubscription(); }).then(sub => setEnabled(Boolean(sub))).catch(setError); }, []);
  async function toggle() { setBusy(true); setError(null); try { if (enabled) await disablePush(); else await enablePush(); setEnabled(!enabled); toast(enabled ? 'Notifications disabled on this phone' : 'Notifications enabled on this phone'); } catch (e) { setError(e); } finally { setBusy(false); } }
  return <section className="card settings-card"><div className="card-header"><div className="section-heading"><Smartphone size={20}/><div><h2>Phone notifications</h2></div></div></div><div className="card-body"><div className="settings-inline"><div><strong>{enabled ? 'Enabled on this device' : 'Disabled on this device'}</strong><p className="muted">{supported ? 'Applies to this browser or installed app only.' : 'On iPhone, add the app to your Home Screen to enable notifications.'}</p></div><Button loading={busy} disabled={!supported} onClick={toggle}><BellRing size={17}/>{enabled ? 'Disable on this phone' : 'Enable on this phone'}</Button></div>{error != null && <ErrorState error={error}/>}</div></section>;
}
function ExportData() {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  async function download(event: React.FormEvent) { event.preventDefault(); setError(null); if (from && to && from > to) { setError(new Error('The end date must be on or after the start date.')); return; } setBusy(true); try { const params = new URLSearchParams(); if (from) params.set('from', from); if (to) params.set('to', to); await apiDownload(`/api/export?${params}`); } catch (e) { setError(e); } finally { setBusy(false); } }
  return <section className="card settings-card"><div className="card-header"><div className="section-heading"><Download size={20}/><div><h2>Export your data</h2></div></div></div><div className="card-body"><p className="muted">Download one Excel file with orders, salesmen &amp; dealers, and your catalogue. Dates apply to orders only.</p><form onSubmit={download}><div className="form-grid"><Field label="From date (optional)" htmlFor="export-from"><input className="input" id="export-from" type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)}/></Field><Field label="To date (optional)" htmlFor="export-to"><input className="input" id="export-to" type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)}/></Field></div>{error != null && <ErrorState error={error}/>}<div className="form-actions"><Button type="submit" loading={busy}><Download size={17}/>Download Excel</Button><span className="field-hint"><ShieldCheck size={14}/> Passwords and secret keys are never exported.</span></div></form></div></section>;
}
export default function SettingsScreen() {
  const query = useQuery({queryKey: ['settings'], queryFn: getSettings});
  return <><PageHeader title="Settings" description="Manage your alerts and keep a copy of your data."/>{query.isPending ? <Spinner/> : query.error ? <ErrorState error={query.error} retry={() => void query.refetch()}/> : <div className="settings-stack"><SettingsForm settings={query.data}/><PhoneNotifications/><ExportData/></div>}</>;
}
