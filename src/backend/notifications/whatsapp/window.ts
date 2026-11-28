import "server-only";
export const WINDOW_MS = 23 * 3600e3 + 50 * 60e3;
export function isWindowOpen(lastHiAt: Date | null, now: Date): boolean {
  if (!lastHiAt) return false;
  const elapsed = now.getTime() - lastHiAt.getTime();
  return elapsed >= 0 && elapsed < WINDOW_MS;
}
export function windowOpenUntil(lastHiAt: Date | null): Date | null {
  return lastHiAt ? new Date(lastHiAt.getTime() + WINDOW_MS) : null;
}
