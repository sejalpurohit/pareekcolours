import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { getProductionData } from '@backend/production/production.service';
import { xlsxResponse } from '@backend/export/excelExport';
import { buildProductionWorkbook, productionFilename } from '@backend/production/production.export';
import { productionQuerySchema } from '@shared/schemas/production';

export const getProductionDataController: ApiAction = async ({ ctx, req }) =>
  getProductionData(ctx!, Object.fromEntries(new URL(req.url).searchParams));

export const exportProductionDataController: ApiAction = async ({ ctx, req }) => {
  const filters = productionQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const data = await getProductionData(ctx!, filters);
  const now = new Date();
  return xlsxResponse(await buildProductionWorkbook(data, filters, now), productionFilename(filters, now));
};
