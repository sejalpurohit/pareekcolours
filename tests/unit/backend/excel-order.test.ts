import { expect, test } from 'vitest';
import ExcelJS from 'exceljs';
import { buildOrderWorkbook, buildDataExportWorkbook, safeCell, validateDateRange, xlsxResponse } from '@backend/export/excelExport';
import type { OrderDetail } from '@shared/api-types';
const order: OrderDetail = {orderId: 'ORD-7K3F9Q', createdAt: '2026-11-13T04:45:00Z', status: 'created', deliveryType: 'transport', transport: null, deliveryAddress: { line1: '12 Strand Road', line2: 'Near GPO', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' }, remark: '=HYPERLINK("x")', placedBy: {id: 'u', fullName: 'Ramesh Patel', role: 'dealer', details: 'Sharma Traders'}, statusChangedAt: null, statusChangedBy: null, items: [{product: 'Interior Emulsion', shade: 'Ivory White', packSize: '4 L', quantity: 10}]};
test('order workbook includes IST time, snapshot items and safe text', async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildOrderWorkbook(order) as unknown as ExcelJS.Buffer);
  const sheet = wb.getWorksheet('Order')!;
  expect(sheet.getCell('B1').value).toBe('ORD-7K3F9Q');
  expect(sheet.getCell('B2').value).toBe('13 Nov 2026, 10:15 am');
  expect(sheet.getCell('B7').value).toBe("'=HYPERLINK(\"x\")");
  expect(sheet.getCell('B7').type).not.toBe(ExcelJS.ValueType.Formula);
  expect(sheet.getCell('B18').value).toBe('Ivory White');
  expect(sheet.getCell('B10').value).toBe('12 Strand Road');
  expect(sheet.getCell('B12').value).toBe('700001');
  expect(sheet.getCell('B13').value).toBe('Kolkata');
  expect(sheet.getCell('B14').value).toBe('West Bengal');
  expect(sheet.getCell('B15').value).toBe('India');
});
test('full export has exactly three sheets and no secret fields', async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildDataExportWorkbook({orders: [order], users: [{id: 'u', full_name: 'Ramesh', email: 'u@example.com', role: 'dealer', details: '=1+1', created_at: order.createdAt, deleted_at: null}], catalog: []}) as unknown as ExcelJS.Buffer);
  expect(wb.worksheets.map(sheet => sheet.name)).toEqual(['Orders', 'Salesmen & Dealers', 'Catalogue']);
  expect(wb.getWorksheet('Salesmen & Dealers')!.getRow(1).values).toEqual([undefined, 'Name', 'Email', 'Type', 'Details', 'Created', 'Deleted on']);
  expect(wb.getWorksheet('Salesmen & Dealers')!.getCell('D2').value).toBe("'=1+1");
});
test('date range uses inclusive IST days and rejects invalid calendar dates', () => {
  expect(validateDateRange({from: '2026-11-14', to: '2026-11-14'})).toEqual({from: '2026-11-13T18:30:00.000Z', toExclusive: '2026-11-14T18:30:00.000Z'});
  expect(() => validateDateRange({from: '2026-02-30'})).toThrow();
  expect(() => validateDateRange({from: '2026-11-14', to: '2026-11-13'})).toThrow();
});
test('neutralizes formula-looking values even after whitespace and sanitizes filenames', () => {
  expect(safeCell('\t=1+1')).toBe("'\t=1+1"); expect(safeCell('Interior Emulsion')).toBe('Interior Emulsion');
  expect(xlsxResponse(Buffer.from('x'), 'a";bad.xlsx').headers.get('Content-Disposition')).toBe('attachment; filename="a__bad.xlsx"');
});

test('quality and absent shades survive the existing order export', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buildOrderWorkbook({ ...order, items: [
    { product: 'Aluminum Paint', quality: 'Aluminum Paint Premium', shade: null, packSize: '20ltr Drum & Paste', quantity: 2 },
    { product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 1 },
  ] }) as unknown as ExcelJS.Buffer);
  const sheet = wb.getWorksheet('Order')!;
  expect(sheet.getRow(17).values).toEqual([undefined, 'Product', 'Quality', 'Shade', 'Pack size', 'Quantity']);
  expect(sheet.getCell('B18').value).toBe('Aluminum Paint Premium');
  expect(sheet.getCell('C18').value).toBe('');
  expect(sheet.getCell('D18').value).toBe('20ltr Drum & Paste');
  expect(sheet.getCell('B19').value).toBe('');
});

test('all-data order rows preserve address snapshots for every item', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buildDataExportWorkbook({ orders: [{ ...order, items: [...order.items, { ...order.items[0], quantity: 3 }] }], users: [], catalog: [] }) as unknown as ExcelJS.Buffer);
  const sheet = wb.getWorksheet('Orders')!;
  for (const [label, expected] of [['Address line 1', '12 Strand Road'], ['Address line 2', 'Near GPO'], ['PIN code', '700001'], ['City/Town', 'Kolkata'], ['State/Union territory', 'West Bengal'], ['Country', 'India']]) {
    const column = (sheet.getRow(1).values as unknown[]).indexOf(label);
    expect(column).toBeGreaterThan(0);
    expect(sheet.getCell(2, column).value).toBe(expected);
    expect(sheet.getCell(3, column).value).toBe(expected);
  }
});

test('historical orders export blank address fields and address text cannot become formulas', async () => {
  const historic = new ExcelJS.Workbook();
  await historic.xlsx.load(await buildOrderWorkbook({ ...order, deliveryAddress: null }) as unknown as ExcelJS.Buffer);
  expect(historic.getWorksheet('Order')!.getCell('B10').value).toBe('');
  expect(historic.getWorksheet('Order')!.getCell('B15').value).toBe('');
  const address = { ...order.deliveryAddress!, line1: '\t=1+1', city: '+Kolkata' };
  for (const [buffer, sheetName, coordinate] of [
    [await buildOrderWorkbook({ ...order, deliveryAddress: address }), 'Order', 'B10'],
    [await buildDataExportWorkbook({ orders: [{ ...order, deliveryAddress: address }], users: [], catalog: [] }), 'Orders', 'G2'],
  ] as const) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const cell = wb.getWorksheet(sheetName)!.getCell(coordinate);
    expect(cell.value).toBe("'\t=1+1");
    expect(cell.type).toBe(ExcelJS.ValueType.String);
  }
});


test('transport names are saved snapshots in individual and full downloads and remain safe spreadsheet text', async () => {
  const transport = { id: '10000000-0000-4000-8000-000000000001', name: '=Original Transport' };
  const selected = { ...order, transport };
  const single = new ExcelJS.Workbook();
  await single.xlsx.load(await buildOrderWorkbook(selected) as unknown as ExcelJS.Buffer);
  const singleSheet = single.getWorksheet('Order')!;
  const transportRow = singleSheet.getRows(1, singleSheet.rowCount)!.find(row => row.getCell(1).value === 'Transport name')!;
  expect(transportRow.getCell(2).value).toBe("'=Original Transport");
  expect(transportRow.getCell(2).type).toBe(ExcelJS.ValueType.String);
  const full = new ExcelJS.Workbook();
  await full.xlsx.load(await buildDataExportWorkbook({ orders: [selected, order], users: [], catalog: [] }) as unknown as ExcelJS.Buffer);
  const fullSheet = full.getWorksheet('Orders')!;
  const column = (fullSheet.getRow(1).values as unknown[]).indexOf('Transport name');
  expect(column).toBe(fullSheet.columnCount);
  expect(fullSheet.getCell(2, column).value).toBe("'=Original Transport");
  expect(fullSheet.getCell(2, column).type).toBe(ExcelJS.ValueType.String);
  expect(fullSheet.getCell(3, column).value).toBe('');
  expect(fullSheet.getCell('F2').value).toBe('Transport');
  expect(full.worksheets.map(sheet => sheet.name)).toEqual(['Orders', 'Salesmen & Dealers', 'Catalogue']);
});
