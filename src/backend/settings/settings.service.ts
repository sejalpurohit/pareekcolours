import "server-only";
import { settingsSummaryRows, whatsappRecipient, updateSettingsRow } from '@backend/models/settings.model';
import type { Ctx } from "@backend/http/context";
import { requireAdmin } from "@backend/auth/session";
import { adminClient } from "@backend/db/adminClient";
import type { SettingsRow } from "@backend/db/database.types";
import { badRequest, conflict, dbError } from "@backend/http/errors";
import type { SettingsView } from "@shared/api-types";
import { settingsPatchSchema, type SettingsPatch } from "@shared/schemas/settings";
import { istMonthKey } from "@shared/format";
import { normalizeIndianMobile } from "@backend/notifications/whatsapp/phone";
import { windowOpenUntil } from "@backend/notifications/whatsapp/window";
export async function getSettings(ctx: Ctx, now = new Date()): Promise<SettingsView> {
  await requireAdmin(ctx);
  const [settings, waiting, failure] = await settingsSummaryRows(ctx.db);
  for (const result of [settings, waiting, failure]) if (result.error) dbError(result.error);
  const s = settings.data!;
  return {
    whatsappMode: s.whatsapp_mode, adminWhatsappNumber: s.admin_whatsapp_number, adminOptedIn: Boolean(s.admin_opted_in_at),
    lastAdminHiAt: s.last_admin_hi_at, windowOpenUntil: windowOpenUntil(s.last_admin_hi_at ? new Date(s.last_admin_hi_at) : null)?.toISOString() ?? null,
    waitingCount: waiting.count ?? 0, freeMessagesThisMonth: s.free_messages_month === istMonthKey(now) ? s.free_messages_count : 0,
    lastFailure: failure.data ? {orderId: failure.data.order_id, error: failure.data.whatsapp_error ?? "Delivery failed", at: failure.data.whatsapp_attempted_at ?? failure.data.created_at} : null,
  };
}
export async function updateSettings(ctx: Ctx, input: SettingsPatch): Promise<SettingsView> {
  await requireAdmin(ctx);
  const patch = settingsPatchSchema.parse(input);
  const number = patch.adminWhatsappNumber?.trim() ? normalizeIndianMobile(patch.adminWhatsappNumber) : null;
  if (patch.adminWhatsappNumber?.trim() && !number) throw badRequest("Enter a 10-digit Indian mobile number", {adminWhatsappNumber: "Enter a 10-digit Indian mobile number"});
  const db = adminClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const updates: Partial<SettingsRow> = {};
    if (patch.whatsappMode !== undefined) updates.whatsapp_mode = patch.whatsappMode;
    let previousNumber: string | null = null;
    if (patch.adminWhatsappNumber !== undefined) {
      const {data: old, error} = await whatsappRecipient(ctx.db);
      if (error) dbError(error);
      previousNumber = old!.admin_whatsapp_number;
      updates.admin_whatsapp_number = number;
      if (previousNumber !== number) { updates.last_admin_hi_at = null; updates.admin_opted_in_at = null; }
    }
    if (patch.adminOptedIn !== undefined) updates.admin_opted_in_at = patch.adminOptedIn ? new Date().toISOString() : null;
    if (!Object.keys(updates).length) return getSettings(ctx);
    // Compare-and-swap protects the number/window pairing when both admins save.
    const {data, error} = await updateSettingsRow(db, updates,
      patch.adminWhatsappNumber !== undefined ? { previousNumber } : undefined);
    if (error) dbError(error);
    if (data?.length) return getSettings(ctx);
  }
  throw conflict("settings_changed", "Settings changed while you were saving. Please refresh and try again.");
}
