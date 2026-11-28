import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { getEnv } from '@backend/config/env';
import { verifySignature, verifyChallenge } from '@backend/notifications/whatsapp/signature';
import { handleWebhookEvent } from '@backend/notifications/whatsapp/webhook';

export const verifyWhatsAppWebhookController: ApiAction = async ({req}) => {
  const challenge = verifyChallenge(new URL(req.url).searchParams, getEnv().WHATSAPP_VERIFY_TOKEN ?? "");
  return new Response(challenge ?? "Forbidden", {status: challenge === null ? 403 : 200, headers: {"Content-Type": "text/plain"}});
};

export const handleWhatsAppWebhookController: ApiAction = async ({req}) => {
  const raw = await req.text();
  if (raw.length > 1024 * 1024) return new Response("Payload too large", {status: 413});
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), getEnv().META_APP_SECRET ?? "")) return new Response("Unauthorized", {status: 401});
  const payload: unknown = JSON.parse(raw);
  // Acknowledge only after durable updates. A 500/503 tells Meta to retry;
  // signatures and atomic claims make repeated deliveries safe.
  await handleWebhookEvent(payload);
  return Response.json({received: true});
};
