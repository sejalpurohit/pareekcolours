import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!secret || !header || !/^sha256=[a-fA-F0-9]{64}$/.test(header)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const supplied = Buffer.from(header.slice(7), "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}
export function verifyChallenge(params: URLSearchParams, token: string): string | null {
  return token && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === token ? params.get("hub.challenge") : null;
}
