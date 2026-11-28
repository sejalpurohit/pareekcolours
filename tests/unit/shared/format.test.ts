import { describe, expect, it } from 'vitest';
import { formatDateTime, formatShortDate, formatQuantity, istMonthKey, istDayStartUtc } from '@shared/format';

describe('Indian Standard Time display', () => {
  it('renders the specified date and lower-case day period', () => {
    expect(formatDateTime('2026-11-13T04:45:00Z')).toBe('13 Nov 2026, 10:15 am');
    expect(formatDateTime('2026-11-13T18:30:00Z')).toBe('14 Nov 2026, 12:00 am');
  });
  it('rolls day and month boundaries in IST', () => {
    expect(formatShortDate('2026-11-13T19:00:00Z')).toBe('14 Nov');
    expect(istMonthKey(new Date('2026-11-30T19:00:00Z'))).toBe('2026-12');
    expect(istMonthKey(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01');
  });
  it('converts an IST calendar date to its UTC start', () => {
    expect(istDayStartUtc('2026-11-14').toISOString()).toBe('2026-11-13T18:30:00.000Z');
    expect(() => istDayStartUtc('2026-02-30')).toThrow();
    expect(() => istDayStartUtc('2026-1-2')).toThrow();
  });
  it('shows packs, without calculating a volume total', () => {
    expect(formatQuantity(10, '4 L')).toBe('10 × 4 L');
  });
});
