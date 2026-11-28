import 'server-only';
import { productionRows } from '@backend/models/production.model';
import { requireAdmin } from '@backend/auth/session';
import type { Ctx } from '@backend/http/context';
import { dbError } from '@backend/http/errors';
import type { ProductionData } from '@shared/api-types';
import { istDayStartUtc } from '@shared/format';
import { ORDER_STATUSES } from '@shared/order-status';
import { PENDING_PRODUCTION_STATUSES, productionQuerySchema } from '@shared/schemas/production';

export async function getProductionData(ctx: Ctx, input: unknown = {}): Promise<ProductionData> {
  await requireAdmin(ctx);
  const query = productionQuerySchema.parse(input);
  const statuses = query.status === 'pending' ? [...PENDING_PRODUCTION_STATUSES]
    : query.status === 'all' ? [...ORDER_STATUSES] : [query.status];
  const { data, error } = await productionRows(ctx.db, {
    p_product: query.product ?? null,
    p_quality: query.quality ?? null,
    p_no_quality: query.noQuality === 'true',
    p_statuses: statuses,
    p_from: query.from ? istDayStartUtc(query.from).toISOString() : null,
    p_to_exclusive: query.to ? new Date(istDayStartUtc(query.to).getTime() + 86400_000).toISOString() : null,
    p_search: query.search || null,
  });
  if (error) dbError(error);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid production data response');
  return data as unknown as ProductionData;
}
