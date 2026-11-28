-- A failure can occur long after order placement. Keep its own timestamp while
-- retaining the five-table design, so the recent-failure banner is accurate.
alter table public.orders add column whatsapp_attempted_at timestamptz;

-- Read and mark notifications using the same clock that creates orders. App
-- hosts and database hosts can have small clock differences.
create function public.notification_time() returns timestamptz
language sql stable security definer set search_path = '' as $$ select now() $$;
revoke all on function public.notification_time() from public, anon, authenticated;
grant execute on function public.notification_time() to service_role;

create function public.mark_notifications_seen(p_user_id uuid, p_at timestamptz default null)
returns void language sql security definer set search_path = '' as $$
  update public.users set notifications_seen_at = coalesce(p_at, clock_timestamp())
  where id = p_user_id and role = 'admin' and deleted_at is null;
$$;
revoke all on function public.mark_notifications_seen(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.mark_notifications_seen(uuid, timestamptz) to service_role;
