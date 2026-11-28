import "server-only";
import ExcelJS from "exceljs";
import type { OrderDetail } from "@shared/api-types";
import type { Ctx } from "@backend/http/context";
import { requireAdmin } from "@backend/auth/session";
import { badRequest } from "@backend/http/errors";
import { formatDateTime, istDayStartUtc } from "@shared/format";
import { STATUS_LABEL } from "@shared/order-status";
import { DELIVERY_LABEL } from "@shared/delivery-type";
import type { CatalogRow, OrderItemRow } from "@backend/db/database.types";
import { productVariantsSchema } from "@shared/schemas/catalog";
import { exportRows, type ExportUser } from '@backend/models/exports.model';
import { toOrderItem, toOrderSnapshot } from "@backend/orders/orders.mapper";
import type { DeliveryAddress } from "@shared/types";
export function safeCell(value: string): string { return /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : value; }
function row(sheet: ExcelJS.Worksheet, cells: (string | number | null | undefined)[]): ExcelJS.Row {
  return sheet.addRow(cells.map(c => typeof c === "string" ? safeCell(c) : c ?? ""));
}
function header(sheet: ExcelJS.Worksheet, cells: string[]): void {
  const r = row(sheet, cells);
  r.font = {bold: true, color: {argb: "FFFFFFFF"}};
  r.fill = {type: "pattern", pattern: "solid", fgColor: {argb: "FF173B50"}};
  r.height = 27;
  r.alignment = {vertical: "middle", wrapText: true};
}
function styleSheet(sheet: ExcelJS.Worksheet): void {
  sheet.properties.defaultRowHeight = 22;
  sheet.eachRow(r => { r.alignment = {vertical: "top", wrapText: true}; });
  sheet.columns.forEach(c => { c.width = 23; });
  sheet.pageSetup = {orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0};
}
function workbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook(); wb.creator = "Pareek Colours"; wb.created = new Date(); return wb;
}
const ADDRESS_COLUMNS = ["Address line 1", "Address line 2", "PIN code", "City/Town", "State/Union territory", "Country"];
function addressCells(address: DeliveryAddress | null): string[] {
  return address ? [address.line1, address.line2, address.pincode, address.city, address.state, "India"] : ADDRESS_COLUMNS.map(() => "");
}
const titleRole = (role: string) => role[0].toUpperCase() + role.slice(1);
export async function buildOrderWorkbook(order: OrderDetail): Promise<Buffer> {
  const wb = workbook(); const sheet = wb.addWorksheet("Order");
  for (const cells of [
    ["Order ID", order.orderId], ["Date (IST)", formatDateTime(order.createdAt)], ["Placed by", order.placedBy.fullName],
    ["Type", titleRole(order.placedBy.role)], ["Details", order.placedBy.details], ["Delivery", DELIVERY_LABEL[order.deliveryType]],
    ["Remark", order.remark], ["Status", STATUS_LABEL[order.status]],
    ["Status last changed", order.statusChangedAt ? `${formatDateTime(order.statusChangedAt)}${order.statusChangedBy ? ` by ${order.statusChangedBy.fullName}` : ""}` : "—"],
  ]) row(sheet, cells);
  const address = addressCells(order.deliveryAddress);
  ADDRESS_COLUMNS.forEach((label, index) => row(sheet, [label, address[index]]));
  if (order.transport) row(sheet, ["Transport name", order.transport.name]);
  const hasQuality = order.items.some(item => item.quality);
  row(sheet, []); header(sheet, ["Product", ...(hasQuality ? ["Quality"] : []), "Shade", "Pack size", "Quantity"]);
  const itemHeaderRow = sheet.rowCount;
  for (const item of order.items) row(sheet, [item.product, ...(hasQuality ? [item.quality] : []), item.shade, item.packSize, item.quantity]);
  styleSheet(sheet); sheet.getColumn(1).width = 30; sheet.getColumn(2).width = 45;
  sheet.views = [{state: "frozen", ySplit: itemHeaderRow}];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export function xlsxResponse(buffer: Buffer, filename: string): Response {
  const safeFilename = filename.replace(/[^A-Za-z0-9_.-]/g, "_");
  return new Response(new Uint8Array(buffer), {headers: {"Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${safeFilename}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}});
}
export type ExportData = {orders: OrderDetail[]; users: ExportUser[]; catalog: CatalogRow[]};
export function validateDateRange(range: {from?: string; to?: string}): {from?: string; toExclusive?: string} {
  for (const date of [range.from, range.to]) {
    if (!date) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(new Date(`${date}T00:00:00Z`).getTime()) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw badRequest("Choose valid dates in YYYY-MM-DD format.");
  }
  if (range.from && range.to && range.from > range.to) throw badRequest("The end date must be on or after the start date.");
  return {from: range.from ? istDayStartUtc(range.from).toISOString() : undefined, toExclusive: range.to ? new Date(istDayStartUtc(range.to).getTime() + 86400e3).toISOString() : undefined};
}
export async function getExportData(ctx: Ctx, range: {from?: string; to?: string}): Promise<ExportData> {
  await requireAdmin(ctx);
  const dates = validateDateRange(range);
  const { orders, users, catalog, items } = await exportRows(ctx, dates);
  const userMap = new Map(users.map(u => [u.id, u]));
  const itemsByOrder = new Map<string, OrderItemRow[]>();
  for (const item of items) itemsByOrder.set(item.order_id, [...(itemsByOrder.get(item.order_id) ?? []), item]);
  const mapped: OrderDetail[] = orders.map(o => {
    const user = userMap.get(o.placed_by)!; const changedBy = o.status_changed_by ? userMap.get(o.status_changed_by) : null;
    return {...toOrderSnapshot(o),
      placedBy: {id: user.id, fullName: user.full_name, role: user.role, details: user.details},
      statusChangedBy: changedBy ? {id: changedBy.id, fullName: changedBy.full_name} : null,
      items: (itemsByOrder.get(o.order_id) ?? []).map(toOrderItem),
    };
  });
  return {orders: mapped, users: users.filter(u => u.role !== "admin"), catalog};
}
export async function buildDataExportWorkbook(data: ExportData): Promise<Buffer> {
  const wb = workbook();
  const orders = wb.addWorksheet("Orders");
  const hasQuality = data.orders.some(order => order.items.some(item => item.quality));
  header(orders, ["Order ID", "Date (IST)", "Placed by", "Type", "Details", "Delivery", ...ADDRESS_COLUMNS, "Remark", "Status", "Status changed (IST)", "Changed by", "Product", ...(hasQuality ? ["Quality"] : []), "Shade", "Pack size", "Quantity", "Transport name"]);
  for (const order of data.orders) for (const item of order.items) row(orders, [order.orderId, formatDateTime(order.createdAt), order.placedBy.fullName, titleRole(order.placedBy.role), order.placedBy.details, DELIVERY_LABEL[order.deliveryType], ...addressCells(order.deliveryAddress), order.remark, STATUS_LABEL[order.status], order.statusChangedAt ? formatDateTime(order.statusChangedAt) : "", order.statusChangedBy?.fullName, item.product, ...(hasQuality ? [item.quality] : []), item.shade, item.packSize, item.quantity, order.transport?.name]);
  const users = wb.addWorksheet("Salesmen & Dealers");
  header(users, ["Name", "Email", "Type", "Details", "Created", "Deleted on"]);
  for (const user of data.users) row(users, [user.full_name, user.email, titleRole(user.role), user.details, formatDateTime(user.created_at), user.deleted_at ? formatDateTime(user.deleted_at) : ""]);
  const catalog = wb.addWorksheet("Catalogue");
  const configuredCatalog = data.catalog.map(item => ({ ...item, variants: item.variants == null ? [] : productVariantsSchema.parse(item.variants) }));
  const hasConfigurations = configuredCatalog.some(item => item.variants.length);
  header(catalog, ["Type", "Name", "Added", "Deleted on", ...(hasConfigurations ? ["Quality", "Shades", "Packing"] : [])]);
  for (const item of configuredCatalog) {
    const cells = [item.type === "pack_size" ? "Pack size" : titleRole(item.type), item.name, formatDateTime(item.created_at), item.deleted_at ? formatDateTime(item.deleted_at) : ""];
    if (hasConfigurations && item.variants?.length) {
      for (const variant of item.variants) row(catalog, [...cells, variant.quality, variant.shades.join("\n"), variant.packSizes.join("\n")]);
    } else row(catalog, cells);
  }
  for (const sheet of wb.worksheets) { styleSheet(sheet); sheet.views = [{state: "frozen", ySplit: 1}]; sheet.autoFilter = {from: {row: 1, column: 1}, to: {row: 1, column: sheet.columnCount}}; }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
