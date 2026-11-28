import type { ZodIssue } from 'zod';

export type FieldErrors = Record<string, string>;

/** Use dotted field paths consistently in forms and API validation responses. */
export function issuesToFieldErrors(issues: readonly Pick<ZodIssue, 'path' | 'message'>[]): FieldErrors {
  return Object.fromEntries(issues.map(issue => [issue.path.map(String).join('.'), issue.message]));
}
