-- Admin-managed transport directory. Account/order associations are not enabled.
begin;

create table public.transports (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100 and name = regexp_replace(btrim(name), '\s+', ' ', 'g')),
  contact_person text check (contact_person is null or (char_length(contact_person) between 1 and 100 and contact_person = btrim(contact_person))),
  phone text check (phone is null or (char_length(phone) <= 30 and phone = btrim(phone)
    and phone ~ '^\+?[0-9 ()-]+$' and char_length(regexp_replace(phone, '[^0-9]', '', 'g')) between 7 and 15)),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index transports_unique_live_name on public.transports(lower(name)) where deleted_at is null;

alter table public.transports enable row level security;
create policy transports_admin_read on public.transports for select to authenticated
  using (public.is_admin());
create policy transports_admin_insert on public.transports for insert to authenticated
  with check (public.is_admin());
create policy transports_admin_update on public.transports for update to authenticated
  using (public.is_admin() and deleted_at is null) with check (public.is_admin());

revoke all on public.transports from public, anon, authenticated;
grant select on public.transports to authenticated;
grant insert (name, contact_person, phone, is_active) on public.transports to authenticated;
grant update (name, contact_person, phone, is_active, deleted_at) on public.transports to authenticated;
grant all on public.transports to service_role;

notify pgrst, 'reload schema';
commit;
