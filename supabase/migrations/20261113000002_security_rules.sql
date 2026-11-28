alter table public.users       enable row level security;
alter table public.catalog     enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.settings    enable row level security;
-- helpers (security definer, fixed search_path)
create function public.is_active_user() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users u where u.id = auth.uid() and u.deleted_at is null) $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users u where u.id = auth.uid() and u.deleted_at is null and u.role = 'admin') $$;
-- users: read own row; admins read all. No writes through the user client (backend uses adminClient after role checks).
create policy users_read on public.users for select to authenticated
  using (id = auth.uid() or public.is_admin());
-- catalog: non-deleted users read non-deleted items; admins read all and write.
create policy catalog_read on public.catalog for select to authenticated
  using (public.is_active_user() and (deleted_at is null or public.is_admin()));
create policy catalog_admin_write on public.catalog for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- orders: own orders, or admin. Inserts only via create_order(). Admins may update status columns only.
create policy orders_read on public.orders for select to authenticated
  using (public.is_admin() or (placed_by = auth.uid() and public.is_active_user()));
create policy orders_admin_update on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke insert, update, delete on public.orders from anon, authenticated;
grant update (status, status_changed_at, status_changed_by) on public.orders to authenticated;
-- order_items: visible if the parent order is visible. Inserts only via create_order().
create policy items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.order_id = order_items.order_id
                 and (public.is_admin() or (o.placed_by = auth.uid() and public.is_active_user()))));
revoke insert, update, delete on public.order_items from anon, authenticated;
-- settings: admins only.
create policy settings_admin on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- anon (not logged in) gets nothing.
revoke all on all tables in schema public from anon;

-- Explicit permissions prevent mutation of identities and historical order items.
revoke insert, update, delete on public.users from authenticated;
revoke delete on public.catalog from authenticated;
grant select on public.users, public.catalog, public.orders, public.order_items, public.settings to authenticated;
grant insert, update on public.catalog to authenticated;
grant select, insert, update on public.settings to authenticated;
revoke execute on function public.is_active_user(), public.is_admin() from public, anon;
grant execute on function public.is_active_user(), public.is_admin() to authenticated;
