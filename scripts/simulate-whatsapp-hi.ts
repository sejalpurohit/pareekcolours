import { config } from "dotenv";
import { createHmac, randomUUID } from "node:crypto";
config({path: ".env.local"});
async function main() {
  if (process.env.WHATSAPP_DRY_RUN !== "true") throw new Error("This simulation requires WHATSAPP_DRY_RUN=true.");
  const base = process.env.APP_BASE_URL;
  if (!base) throw new Error("Set APP_BASE_URL in .env.local first.");
  const url = new URL(base);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("This script only sends to a local development server.");
  const secret = process.env.META_APP_SECRET;
  if (!secret) throw new Error("Set META_APP_SECRET in .env.local first.");
  const {createClient} = await import("@supabase/supabase-js");
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
  const {data, error} = await db.from("settings").select("admin_whatsapp_number").eq("id", true).single();
  if (error || !data?.admin_whatsapp_number) throw new Error("Save an admin WhatsApp number in Settings first.");
  const body = JSON.stringify({object: "whatsapp_business_account", entry: [{changes: [{field: "messages", value: {messages: [{from: data.admin_whatsapp_number.replace(/^\+/, ""), id: `local-${randomUUID()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: {body: "hi"}}]}}]}]});
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  const response = await fetch(new URL("/api/whatsapp/webhook", base), {method: "POST", headers: {"Content-Type": "application/json", "X-Hub-Signature-256": signature}, body});
  if (!response.ok) throw new Error(`Local webhook returned ${response.status}`);
  console.info("Local hi accepted. Check the development server for dry-run alert output.");
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Simulation failed"); process.exitCode = 1; });
