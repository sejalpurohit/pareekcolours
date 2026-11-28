import { api } from '@frontend/api-client/client';
function decodeKey(input: string): Uint8Array<ArrayBuffer> {
  const decoded = atob(input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - input.length % 4) % 4));
  const result = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) result[i] = decoded.charCodeAt(i);
  return result;
}
export function supportsPush(): boolean { return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!supportsPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration ? registration.pushManager.getSubscription() : null;
}
export async function enablePush(): Promise<void> {
  if (!supportsPush()) throw new Error('This browser does not support phone notifications. On iPhone, install the app to your Home Screen first.');
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error('Phone notifications have not been configured yet.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Allow notifications in your browser settings, then try again.');
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing ?? await registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: decodeKey(key)});
  try { await api<void>('/api/push/subscribe', {method: 'POST', body: JSON.stringify({subscription: subscription.toJSON()})}); }
  catch (error) { if (!existing) await subscription.unsubscribe(); throw error; }
}
export async function disablePush(): Promise<void> {
  const subscription = await currentPushSubscription();
  if (!subscription) { await clearDevicePush(); return; }
  try { await api<void>('/api/push/subscribe', {method: 'DELETE', body: JSON.stringify({endpoint: subscription.endpoint}), signal: AbortSignal.timeout(5000)}); }
  finally { await clearDevicePush(); }
}

/** Remove this browser's subscription and already displayed alerts when its account changes. */
export async function clearDevicePush(): Promise<void> {
  if (!supportsPush()) return;
  const registration = await navigator.serviceWorker.getRegistration('/');
  if (!registration) return;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) await subscription.unsubscribe();
  const notifications = await registration.getNotifications();
  notifications.forEach(notification => notification.close());
}
