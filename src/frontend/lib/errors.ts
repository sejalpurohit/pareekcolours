/** Preserve useful request errors and provide a safe fallback for unknown failures. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
