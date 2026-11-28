import "server-only";
import { z } from "zod";
import type { Ctx } from "@backend/http/context";
import type { TransportRow } from "@backend/db/database.types";
import { requireActive, requireAdmin } from "@backend/auth/session";
import { conflict, dbError, notFound } from "@backend/http/errors";
import type { TransportChoice, TransportListItem } from "@shared/api-types";
import { createTransportSchema, updateTransportSchema, transportListQuerySchema, type TransportListQuery } from "@shared/schemas/transport";
import { transportRows, insertTransportRow, updateTransportRow, softDeleteTransportRow, transportOptions } from "@backend/models/transports.model";

const transportIdSchema = z.object({ id: z.uuid('Choose a valid transport') });
const view = (row: TransportRow): TransportListItem => ({
  id: row.id, name: row.name, contactPerson: row.contact_person, phone: row.phone,
  isActive: row.is_active, createdAt: row.created_at, deletedAt: row.deleted_at,
});
function saveError(error: { code?: string; message: string }): never {
  if (error.code === "23505") throw conflict("transport_name_taken", "A transport with this name already exists.");
  return dbError(error);
}
export async function listTransports(ctx: Ctx, query: Partial<TransportListQuery> = {}): Promise<TransportListItem[]> {
  await requireAdmin(ctx);
  const parsed = transportListQuerySchema.parse(query);
  const search = parsed.search?.toLowerCase() ?? "";
  return (await transportRows(ctx, parsed))
    .filter(row => !search || [row.name, row.contact_person, row.phone].some(value => value?.toLowerCase().includes(search)))
    .map(view);
}
export async function createTransport(ctx: Ctx, input: unknown): Promise<TransportListItem> {
  await requireAdmin(ctx);
  const parsed = createTransportSchema.parse(input);
  const { data, error } = await insertTransportRow(ctx.db, {
    name: parsed.name, contact_person: parsed.contactPerson ?? null, phone: parsed.phone ?? null, is_active: parsed.isActive,
  });
  if (error) saveError(error);
  return view(data!);
}
export async function updateTransport(ctx: Ctx, id: string, input: unknown): Promise<TransportListItem> {
  await requireAdmin(ctx);
  transportIdSchema.parse({ id });
  const parsed = updateTransportSchema.parse(input);
  const patch: Partial<TransportRow> = {};
  if (parsed.name !== undefined) patch.name = parsed.name;
  if (parsed.contactPerson !== undefined) patch.contact_person = parsed.contactPerson;
  if (parsed.phone !== undefined) patch.phone = parsed.phone;
  if (parsed.isActive !== undefined) patch.is_active = parsed.isActive;
  const { data, error } = await updateTransportRow(ctx.db, id, patch);
  if (error) saveError(error);
  if (!data) throw notFound("Transport not found");
  return view(data);
}
export async function deleteTransport(ctx: Ctx, id: string): Promise<void> {
  await requireAdmin(ctx);
  transportIdSchema.parse({ id });
  const { data, error } = await softDeleteTransportRow(ctx.db, id, new Date().toISOString());
  if (error) dbError(error);
  if (!data) throw notFound("Transport not found");
}

export async function listTransportOptions(ctx: Ctx): Promise<TransportChoice[]> {
  await requireActive(ctx);
  // The guarded SQL aggregate exposes only names/IDs and is not capped by the REST row limit.
  const { data, error } = await transportOptions(ctx.db);
  if (error) dbError(error);
  return z.array(z.object({ id: z.uuid(), name: z.string().min(1).max(100) })).parse(data ?? []);
}
