const TIME_ZONE = 'Asia/Kolkata';

function parts(date: Date, options: Intl.DateTimeFormatOptions): Record<string, string> {
  if (!Number.isFinite(date.getTime())) throw new RangeError('Invalid date');
  return Object.fromEntries(new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, ...options }).formatToParts(date).map(part => [part.type, part.value]));
}

export function formatDateTime(iso: string): string {
  const p = parts(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod.toLowerCase()}`;
}
export function formatShortDate(iso: string): string {
  const p = parts(new Date(iso), { day: 'numeric', month: 'short' });
  return `${p.day} ${p.month}`;
}
export function formatQuantity(qty: number, packSize: string): string { return `${qty} × ${packSize}`; }
export function istMonthKey(date: Date): string {
  const p = parts(date, { year: 'numeric', month: '2-digit' });
  return `${p.year}-${p.month}`;
}
export function istDayStartUtc(ymd: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) throw new RangeError('Use a date in YYYY-MM-DD format');
  const midnight = new Date(`${ymd}T00:00:00.000Z`);
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== ymd) throw new RangeError('Invalid calendar date');
  return new Date(midnight.getTime() - (5 * 60 + 30) * 60_000);
}
