import { expect, test } from 'vitest';
import ExcelJS from 'exceljs';
import type { ProductionData } from '@shared/api-types';
import { productionQuerySchema } from '@shared/schemas/production';
import { buildProductionWorkbook, productionFilename } from '@backend/production/production.export';

const firstOrder = { orderId: 'ORD-234567', createdAt: '2026-11-27T18:30:00Z', status: 'confirmed' as const, placedBy: { id: 'dealer', fullName: 'Dealer One', role: 'dealer' as const }, packs: 2 };
const report: ProductionData = {
  summary: { orderCount: 2, productCount: 2, totalPacks: 9, groupCount: 2, accountCount: 2 },
  rows: [
    { product: 'Aluminum Paint', quality: 'Aluminum Paint Premium', shade: null, packSize: '20ltr Drum & Paste', packs: 5, orderCount: 2, accountCount: 2, orders: [firstOrder, { ...firstOrder, orderId: 'ORD-345678', placedBy: { id: 'salesman', fullName: 'Salesman Two', role: 'salesman' }, packs: 3 }] },
    { product: 'Thinner', quality: null, shade: null, packSize: '200ml x20pc box', packs: 4, orderCount: 1, accountCount: 1, orders: [{ ...firstOrder, packs: 4 }] },
  ],
};
const now = new Date('2026-11-27T20:00:00Z');
const rowWith = (sheet: ExcelJS.Worksheet, label: string) => {
  let found: ExcelJS.Row | undefined;
  sheet.eachRow(row => { if (row.getCell(1).value === label) found = row; });
  if (!found) throw new Error(`Missing row: ${label}`);
  return found;
};

test('production workbook exports exact pack totals and the contributing orders without multiplying pack labels', async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await buildProductionWorkbook(report, productionQuerySchema.parse({}), now) as unknown as ExcelJS.Buffer);
  expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(['Production Data', 'Contributing Orders']);
  const production = workbook.getWorksheet('Production Data')!;
  const header = rowWith(production, 'Product');
  expect(header.values).toEqual([undefined, 'Product', 'Quality', 'Shade', 'Pack size', 'Total packs', 'Orders', 'Accounts']);
  expect(production.getRow(header.number + 1).values).toEqual([undefined, 'Aluminum Paint', 'Aluminum Paint Premium', '', '20ltr Drum & Paste', 5, 2, 2]);
  expect(production.getRow(header.number + 2).values).toEqual([undefined, 'Thinner', '', '', '200ml x20pc box', 4, 1, 1]);
  expect(production.getCell(header.number + 1, 5).type).toBe(ExcelJS.ValueType.Number);
  expect(rowWith(production, 'Matching orders').values).toEqual([undefined, 'Matching orders', 2, 'Accounts', 2]);
  expect(rowWith(production, 'Total packs').getCell(2).value).toBe(9);
  expect(rowWith(production, 'Status scope').getCell(2).value).toBe('Pending production: Created, Confirmed, In production');
  expect(rowWith(production, 'Generated (IST)').getCell(2).value).toBe('28 Nov 2026, 1:30 am');
  expect(production.views[0]).toMatchObject({ state: 'frozen', ySplit: header.number });
  const orders = workbook.getWorksheet('Contributing Orders')!;
  const ordersHeader = rowWith(orders, 'Product');
  expect(orders.getRow(ordersHeader.number + 1).values).toEqual([undefined, 'Aluminum Paint', 'Aluminum Paint Premium', '', '20ltr Drum & Paste', 'ORD-234567', '28 Nov 2026, 12:00 am', 'Dealer One', 'Dealer', 2, 'Confirmed']);
  expect(orders.getRow(ordersHeader.number + 2).getCell(8).value).toBe('Salesman');
  expect(orders.getRow(ordersHeader.number + 3).getCell(9).value).toBe(4);
  expect(orders.rowCount - ordersHeader.number).toBe(3);
  expect(ordersHeader.values).not.toContain('Address');
});

test('production export quotes formula-like snapshot text and filter context', async () => {
  const group = { ...report.rows[0], product: '=PRODUCT', quality: '\t@QUALITY', shade: '+SHADE', packSize: '-PACK', orders: [{ ...firstOrder, orderId: '=ORDER', placedBy: { ...firstOrder.placedBy, fullName: ' \t=NAME' } }] };
  const filters = productionQuerySchema.parse({ product: '=PRODUCT', quality: '\t@QUALITY', search: '=SEARCH', status: 'all', from: '2026-11-28', to: '2026-11-28' });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await buildProductionWorkbook({ ...report, rows: [group] }, filters, now) as unknown as ExcelJS.Buffer);
  for (const sheet of workbook.worksheets) {
    expect(rowWith(sheet, 'Search').getCell(2).value).toBe("'=SEARCH");
    expect(rowWith(sheet, 'Status scope').getCell(2).value).toBe('All statuses');
    expect(rowWith(sheet, 'From date (IST)').values).toEqual([undefined, 'From date (IST)', '2026-11-28', 'To date (IST)', '2026-11-28']);
    const item = sheet.getRow(rowWith(sheet, 'Product').number + 1);
    expect(item.getCell(1).value).toBe("'=PRODUCT");
    expect(item.getCell(2).value).toBe("'\t@QUALITY");
    expect(item.getCell(3).value).toBe("'+SHADE");
    expect(item.getCell(4).value).toBe("'-PACK");
    expect(item.getCell(1).type).toBe(ExcelJS.ValueType.String);
  }
  const orders = workbook.getWorksheet('Contributing Orders')!;
  const item = orders.getRow(rowWith(orders, 'Product').number + 1);
  expect(item.getCell(5).value).toBe("'=ORDER");
  expect(item.getCell(7).value).toBe("' \t=NAME");
});

test('empty production exports preserve zero totals, a null-quality filter and headings', async () => {
  const empty: ProductionData = { summary: { orderCount: 0, productCount: 0, totalPacks: 0, groupCount: 0, accountCount: 0 }, rows: [] };
  const filters = productionQuerySchema.parse({ product: 'Thinner', noQuality: 'true', status: 'cancelled' });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await buildProductionWorkbook(empty, filters, now) as unknown as ExcelJS.Buffer);
  for (const sheet of workbook.worksheets) {
    const header = rowWith(sheet, 'Product');
    expect(sheet.rowCount).toBe(header.number);
    expect(sheet.getRow(5).values).toEqual([undefined, 'Product', 'Thinner', 'Quality', 'No quality']);
    expect(rowWith(sheet, 'Total packs').getCell(2).value).toBe(0);
    expect(rowWith(sheet, 'Status scope').getCell(2).value).toBe('Cancelled');
    expect(sheet.autoFilter).toBeDefined();
  }
  expect(productionFilename(filters, now)).toBe('production-data-Thinner-No quality-2026-11-28.xlsx');
});
