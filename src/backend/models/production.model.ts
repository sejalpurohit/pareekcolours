import 'server-only';
import type { Ctx } from '@backend/http/context';
import type { Database } from '@backend/db/database.types';

export function productionRows(db: Ctx['db'], args: Database['public']['Functions']['production_data']['Args']) {
  return db.rpc('production_data', args);
}
