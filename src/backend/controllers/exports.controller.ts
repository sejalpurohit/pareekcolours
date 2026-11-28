import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { buildDataExportWorkbook, getExportData, xlsxResponse } from '@backend/export/excelExport';

export const exportDataController: ApiAction = async ({ctx, req}) => {
  const query = new URL(req.url).searchParams;
  const data = await getExportData(ctx!, {from: query.get("from") || undefined, to: query.get("to") || undefined});
  const date = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
  return xlsxResponse(await buildDataExportWorkbook(data), `order-app-export-${date}.xlsx`);
};
