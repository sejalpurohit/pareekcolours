import "server-only";
export function normalizeIndianMobile(input: string): string | null {
  if (!/^[\d\s()+-]+$/.test(input)) return null;
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}
export function sameNumber(a: string, b: string): boolean {
  const normalized = normalizeIndianMobile(a);
  return normalized !== null && normalized === normalizeIndianMobile(b);
}
