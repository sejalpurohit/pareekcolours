import 'server-only';
import ExcelJS from 'exceljs';
import { safeCell } from '@backend/export/excelExport';
import type { ProductionData } from '@shared/api-types';
import { formatDateTime } from '@shared/format';
import { STATUS_LABEL } from '@shared/order-status';
import type { ProductionQuery } from '@shared/schemas/production';

function addRow(sheet: ExcelJS.Worksheet, values: (string | number | null | undefined)[]) {
  return sheet.addRow(values.map(value => typeof value === 'string' ? safeCell(value) : value ?? ''));
}

function contextRows(sheet: ExcelJS.Worksheet, data: ProductionData, filters: ProductionQuery, now: Date) {
  addRow(sheet, ['Production Data']).font = { bold: true, size: 18, color: { argb: 'FF5F3085' } };
  addRow(sheet, ['Generated (IST)', formatDateTime(now.toISOString())]);
  addRow(sheet, ['Status scope', filters.status === 'pending' ? 'Pending production: Created, Confirmed, In production'
    : filters.status === 'all' ? 'All statuses' : STATUS_LABEL[filters.status]]);
  addRow(sheet, ['From date (IST)', filters.from ?? 'All dates', 'To date (IST)', filters.to ?? 'All dates']);
  addRow(sheet, ['Product', filters.product ?? 'All products', 'Quality', filters.noQuality ? 'No quality' : filters.quality ?? 'All qualities']);
  if (filters.search) addRow(sheet, ['Search', filters.search]);
  addRow(sheet, ['Matching orders', data.summary.orderCount, 'Accounts', data.summary.accountCount]);
  addRow(sheet, ['Total packs', data.summary.totalPacks, 'Product options', data.summary.groupCount]);
  addRow(sheet, []);
}

function tableHeader(sheet: ExcelJS.Worksheet, labels: string[]) {
  const header = addRow(sheet, labels);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5F3085' } };
  header.height = 28;
  sheet.views = [{ state: 'frozen', ySplit: header.number }];
  sheet.autoFilter = { from: { row: header.number, column: 1 }, to: { row: header.number, column: labels.length } };
}

export async function buildProductionWorkbook(data: ProductionData, filters: ProductionQuery, now = new Date()): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Pareek Colours'; workbook.created = now;
  const production = workbook.addWorksheet('Production Data');
  contextRows(production, data, filters, now);
  tableHeader(production, ['Product', 'Quality', 'Shade', 'Pack size', 'Total packs', 'Orders', 'Accounts']);
  for (const row of data.rows) addRow(production, [row.product, row.quality, row.shade, row.packSize, row.packs, row.orderCount, row.accountCount]);

  const orders = workbook.addWorksheet('Contributing Orders');
  contextRows(orders, data, filters, now);
  tableHeader(orders, ['Product', 'Quality', 'Shade', 'Pack size', 'Order ID', 'Date (IST)', 'Placed by', 'Role', 'Total packs', 'Status']);
  for (const row of data.rows) for (const order of row.orders) addRow(orders, [
    row.product, row.quality, row.shade, row.packSize, order.orderId, formatDateTime(order.createdAt),
    order.placedBy.fullName, order.placedBy.role === 'salesman' ? 'Salesman' : order.placedBy.role === 'dealer' ? 'Dealer' : 'Admin', order.packs, STATUS_LABEL[order.status],
  ]);

  for (const sheet of workbook.worksheets) {
    sheet.properties.defaultRowHeight = 23;
    sheet.eachRow(row => { row.alignment = { vertical: 'top', wrapText: true }; });
    sheet.columns.forEach(column => { column.width = 25; });
    sheet.getColumn(1).width = 32; sheet.getColumn(2).width = 30;
    sheet.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function productionFilename(filters: ProductionQuery, now = new Date()): string {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const selection = [filters.product, filters.quality, filters.noQuality ? 'No quality' : undefined].filter(Boolean).join('-');
  return `production-data${selection ? `-${selection}` : ''}-${date}.xlsx`;
}
