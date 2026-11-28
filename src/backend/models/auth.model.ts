import 'server-only';
import type { Ctx } from '@backend/http/context';

export function accountById(db: Ctx['db'], id: string) {
  return db.from('users').select('*').eq('id', id).maybeSingle();
}

export function accountByEmail(db: Ctx['db'], email: string) {
  return db.from('users').select('*').eq('email', email).maybeSingle();
}

export function accountAccess(db: Ctx['db'], id: string) {
  return db.from('users').select('role,deleted_at,is_active').eq('id', id).maybeSingle();
}
