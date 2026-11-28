import "server-only";
import { randomUUID } from "node:crypto";
import { whatsappApiConfigSchema, type Env } from "@backend/config/env";
export type WhatsAppClient = {
  sendText(to: string, body: string): Promise<{messageId: string}>;
  sendTemplate(to: string, name: string, params: string[]): Promise<{messageId: string}>;
};
type ClientEnv = Pick<Env, "WHATSAPP_DRY_RUN" | "WHATSAPP_TOKEN" | "WHATSAPP_PHONE_NUMBER_ID" | "WHATSAPP_API_BASE_URL" | "WHATSAPP_API_VERSION" | "WHATSAPP_TEMPLATE_LANGUAGE">;
export function createWhatsAppClient(env: ClientEnv): WhatsAppClient {
  async function send(to: string, message: object): Promise<{messageId: string}> {
    if (env.WHATSAPP_DRY_RUN) {
      console.info("[WhatsApp dry run]", JSON.stringify({to, ...message}));
      return {messageId: `dry-${randomUUID()}`};
    }
    if (!env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_TOKEN) throw new Error("WhatsApp is not configured");
    const config = whatsappApiConfigSchema.safeParse(env);
    if (!config.success || !/^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID)) throw new Error("Invalid WhatsApp API configuration");
    const { WHATSAPP_API_BASE_URL: base, WHATSAPP_API_VERSION: version } = config.data;
    const response = await fetch(`${base}/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST", headers: {Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json"},
      body: JSON.stringify({messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), ...message}),
      signal: AbortSignal.timeout(4500),
    });
    const data = await response.json() as {messages?: {id: string}[]; error?: {code?: number; message?: string}};
    if (!response.ok) throw new Error(`Meta ${data.error?.code ?? response.status}: ${data.error?.message ?? "Message delivery failed"}`);
    const messageId = data.messages?.[0]?.id;
    if (!messageId) throw new Error("Meta did not return a message ID");
    return {messageId};
  }
  return {
    sendText: (to, body) => send(to, {type: "text", text: {body, preview_url: false}}),
    sendTemplate: (to, name, params) => send(to, {type: "template", template: {name, language: {code: env.WHATSAPP_TEMPLATE_LANGUAGE}, components: [{type: "body", parameters: params.map(text => ({type: "text", text}))}]}}),
  };
}
