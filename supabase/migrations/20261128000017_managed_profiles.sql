-- Structured dealer/salesperson profiles, reversible account status and assignments.
-- Existing accounts remain active and historical order snapshots are unchanged.
begin;

alter table public.users
  add column company_name text,
  add column gst_number text,
  add column mobile_number text,
  add column address jsonb,
  add column employee_code text,
  add column joining_date date,
  add column is_active boolean not null default true,
  add constraint users_company_name_check check (company_name is null or char_length(company_name) between 1 and 200),
  add constraint users_gst_number_check check (gst_number is null or gst_number ~ '^[0-9A-Z]{15}$'),
  add constraint users_mobile_number_check check (mobile_number is null or mobile_number ~ '^[0-9]{10}$'),
  add constraint users_address_check check (address is null or public.valid_delivery_address(address)),
  add constraint users_employee_code_check check (employee_code is null or char_length(employee_code) between 1 and 50),
  add constraint users_admin_active_check check (role <> 'admin' or is_active);

create table public.salesperson_dealers (
  salesperson_id uuid not null references public.users(id),
  dealer_id uuid not null references public.users(id),
  created_at timestamptz not null default now(),
  primary key (salesperson_id, dealer_id),
  check (salesperson_id <> dealer_id)
);
create index salesperson_dealers_dealer_idx on public.salesperson_dealers(dealer_id);
alter table public.salesperson_dealers enable row level security;
create policy salesperson_dealers_admin_read on public.salesperson_dealers for select to authenticated
  using (public.is_admin());
revoke all on public.salesperson_dealers from public, anon, authenticated;
grant select on public.salesperson_dealers to authenticated;
grant all on public.salesperson_dealers to service_role;

-- Enforce role/soft-deletion rules even for privileged writes. Inactive dealers
-- remain assignable, and existing links survive later deactivation/deletion.
create function public.check_salesperson_dealer_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from public.users where id = new.salesperson_id and role = 'salesman' and deleted_at is null for share;
  if not found then raise exception 'invalid_dealer_assignment' using errcode = '22023'; end if;
  perform 1 from public.users where id = new.dealer_id and role = 'dealer' and deleted_at is null for share;
  if not found then raise exception 'invalid_dealer_assignment' using errcode = '22023'; end if;
  return new;
end $$;
revoke execute on function public.check_salesperson_dealer_assignment() from public, anon, authenticated;
create trigger salesperson_dealers_roles before insert or update on public.salesperson_dealers
  for each row execute function public.check_salesperson_dealer_assignment();

-- Profile edits and replacement dealer selections commit together. Only the
-- server's service client can call this after checking the current admin.
create function public.save_managed_user(p_user_id uuid, p_profile jsonb, p_dealer_ids uuid[] default null)
returns public.users language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.users%rowtype;
  v_next public.users%rowtype;
  v_saved public.users%rowtype;
  v_exists boolean;
  v_key text;
  v_count integer;
begin
  if p_user_id is null or jsonb_typeof(p_profile) is distinct from 'object'
     or p_profile - array['email','full_name','role','details','company_name','gst_number','mobile_number','address','employee_code','joining_date','is_active']::text[] <> '{}'::jsonb then
    raise exception 'invalid_profile' using errcode = '22023';
  end if;
  foreach v_key in array array['email','full_name','role','details','company_name','gst_number','mobile_number','employee_code','joining_date'] loop
    if p_profile ? v_key and jsonb_typeof(p_profile->v_key) not in ('string','null') then
      raise exception 'invalid_profile' using errcode = '22023';
    end if;
  end loop;
  if p_profile ? 'is_active' and jsonb_typeof(p_profile->'is_active') is distinct from 'boolean' then
    raise exception 'invalid_profile' using errcode = '22023';
  end if;
  select * into v_existing from public.users where id = p_user_id for update;
  v_exists := found;
  if v_exists and v_existing.deleted_at is not null then
    raise exception 'user_not_found' using errcode = '22023';
  end if;
  if v_exists and (v_existing.role = 'admin' or (p_profile ? 'role' and p_profile->>'role' is distinct from v_existing.role::text)) then
    raise exception 'managed_role_required' using errcode = '22023';
  end if;
  v_next := jsonb_populate_record(v_existing, p_profile);
  if not v_exists and not (p_profile ? 'is_active') then v_next.is_active := true; end if;
  if v_next.role is null or v_next.role not in ('dealer','salesman') then
    raise exception 'managed_role_required' using errcode = '22023';
  end if;
  if v_next.full_name is null or char_length(btrim(v_next.full_name)) not between 1 and 100
     or v_next.email is null or char_length(v_next.email) not between 3 and 254
     or v_next.email <> lower(btrim(v_next.email)) or position('@' in v_next.email) < 2
     or (v_next.details is not null and char_length(v_next.details) > 200) then
    raise exception 'invalid_profile' using errcode = '22023';
  end if;
  if p_dealer_ids is not null then
    if cardinality(p_dealer_ids) > 10000 or array_position(p_dealer_ids, null) is not null
       or (v_next.role <> 'salesman' and cardinality(p_dealer_ids) > 0) then
      raise exception 'invalid_dealer_assignment' using errcode = '22023';
    end if;
    perform 1 from public.users where id = any(p_dealer_ids) and role = 'dealer' and deleted_at is null order by id for share;
    get diagnostics v_count = row_count;
    if v_count <> (select count(distinct id) from unnest(p_dealer_ids) as ids(id)) then
      raise exception 'invalid_dealer_assignment' using errcode = '22023';
    end if;
  end if;
  if v_exists then
    update public.users set full_name = v_next.full_name, email = v_next.email, details = v_next.details,
      company_name = v_next.company_name, gst_number = v_next.gst_number, mobile_number = v_next.mobile_number,
      address = v_next.address, employee_code = v_next.employee_code, joining_date = v_next.joining_date,
      is_active = v_next.is_active
    where id = p_user_id returning * into v_saved;
  else
    insert into public.users(id, full_name, email, role, details, company_name, gst_number, mobile_number, address, employee_code, joining_date, is_active)
    values(p_user_id, v_next.full_name, v_next.email, v_next.role, v_next.details, v_next.company_name, v_next.gst_number,
      v_next.mobile_number, v_next.address, v_next.employee_code, v_next.joining_date, v_next.is_active)
    returning * into v_saved;
  end if;
  if p_dealer_ids is not null then
    delete from public.salesperson_dealers where salesperson_id = p_user_id and not (dealer_id = any(p_dealer_ids));
    insert into public.salesperson_dealers(salesperson_id, dealer_id)
    select p_user_id, id from (select distinct unnest(p_dealer_ids) as id) ids
    where not exists (select 1 from public.salesperson_dealers d where d.salesperson_id = p_user_id and d.dealer_id = ids.id);
  end if;
  return v_saved;
end $$;
revoke execute on function public.save_managed_user(uuid,jsonb,uuid[]) from public, anon, authenticated;
grant execute on function public.save_managed_user(uuid,jsonb,uuid[]) to service_role;

-- The self-profile read remains available so the API can explain deactivation.
-- All other activity checks immediately reject inactive live sessions.
create or replace function public.is_active_user() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users u where u.id = auth.uid() and u.deleted_at is null and u.is_active) $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users u where u.id = auth.uid() and u.deleted_at is null and u.is_active and u.role = 'admin') $$;

-- Keep catalog/address/quantity validation identical while revoking inactive callers.
create or replace function public.create_order(p_delivery_type public.delivery_type, p_remark text, p_items jsonb, p_delivery_address jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id text;
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_item jsonb;
  v_product public.catalog%rowtype;
  v_variant jsonb;
  v_quality text;
  v_shade text;
  v_address jsonb;
begin
  if not exists (select 1 from public.users where id = v_uid and deleted_at is null and is_active and role in ('dealer', 'salesman')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Normalize optional fields and surrounding spaces before storing the exact
  -- confirmed destination. Both delivery methods use this same address.
  if jsonb_typeof(p_delivery_address) is distinct from 'object'
     or jsonb_typeof(p_delivery_address->'line1') is distinct from 'string'
     or jsonb_typeof(p_delivery_address->'pincode') is distinct from 'string'
     or jsonb_typeof(p_delivery_address->'city') is distinct from 'string'
     or jsonb_typeof(p_delivery_address->'state') is distinct from 'string'
     or (p_delivery_address ? 'line2' and jsonb_typeof(p_delivery_address->'line2') is distinct from 'string')
     or (p_delivery_address ? 'country' and jsonb_typeof(p_delivery_address->'country') is distinct from 'string') then
    raise exception 'invalid_delivery_address' using errcode = '22023';
  end if;
  v_address := jsonb_build_object(
    'line1', regexp_replace(p_delivery_address->>'line1', '^\s+|\s+$', '', 'g'),
    'line2', regexp_replace(coalesce(p_delivery_address->>'line2', ''), '^\s+|\s+$', '', 'g'),
    'pincode', regexp_replace(p_delivery_address->>'pincode', '^\s+|\s+$', '', 'g'),
    'city', regexp_replace(p_delivery_address->>'city', '^\s+|\s+$', '', 'g'),
    'state', regexp_replace(p_delivery_address->>'state', '^\s+|\s+$', '', 'g'),
    'country', coalesce(p_delivery_address->>'country', 'IN')
  );
  if not public.valid_delivery_address(v_address) then
    raise exception 'invalid_delivery_address' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'invalid_items' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) not between 1 and 200 then raise exception 'invalid_items' using errcode = '22023'; end if;
  if p_delivery_type is null or char_length(coalesce(p_remark, '')) > 1000 then raise exception 'invalid_order' using errcode = '22023'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) is distinct from 'object'
       or jsonb_typeof(v_item->'product') is distinct from 'string'
       or jsonb_typeof(v_item->'packSize') is distinct from 'string'
       or jsonb_typeof(v_item->'quantity') is distinct from 'number'
       or (v_item ? 'quality' and jsonb_typeof(v_item->'quality') not in ('null', 'string'))
       or (v_item ? 'shade' and jsonb_typeof(v_item->'shade') not in ('null', 'string')) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;
    if (v_item->>'quantity')::numeric <> trunc((v_item->>'quantity')::numeric)
       or (v_item->>'quantity')::numeric not between 1 and 100000 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_quality := v_item->>'quality';
    v_shade := v_item->>'shade';
    if (v_quality is not null and char_length(btrim(v_quality)) not between 1 and 100)
       or (v_shade is not null and char_length(btrim(v_shade)) not between 1 and 100) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;

    select * into v_product from public.catalog
    where type = 'product' and deleted_at is null and name = v_item->>'product' for share;
    if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;

    -- Products stay unavailable for new orders until the admin assigns their options.
    if v_product.variants is null then
      raise exception 'item_unavailable' using errcode = '22023';
    else
      select value into v_variant from jsonb_array_elements(v_product.variants)
      where (value->>'quality') is not distinct from v_quality;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      if v_quality is not null then
        perform 1 from public.catalog where type = 'quality' and deleted_at is null and lower(name) = lower(v_quality) for share;
        if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      end if;
      if jsonb_array_length(v_variant->'shades') = 0 then
        if v_shade is not null then raise exception 'item_unavailable' using errcode = '22023'; end if;
      else
        if v_shade is null or not ((v_variant->'shades') ? v_shade) then raise exception 'item_unavailable' using errcode = '22023'; end if;
        perform 1 from public.catalog where type = 'shade' and deleted_at is null and lower(name) = lower(v_shade) for share;
        if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      end if;
      if not ((v_variant->'packSizes') ? (v_item->>'packSize')) then raise exception 'item_unavailable' using errcode = '22023'; end if;
      perform 1 from public.catalog where type = 'pack_size' and deleted_at is null and lower(name) = lower(v_item->>'packSize') for share;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
    end if;
  end loop;

  loop
    v_id := 'ORD-' || (select string_agg(substr(v_alphabet, 1 + floor(random() * char_length(v_alphabet))::int, 1), '') from generate_series(1, 6));
    begin
      insert into public.orders (order_id, placed_by, delivery_type, delivery_address, remark)
      values (v_id, v_uid, p_delivery_type, v_address, nullif(trim(p_remark), ''));
      exit;
    exception when unique_violation then
      -- Extremely rare: try another ID, as in the original ordering function.
    end;
  end loop;
  insert into public.order_items (order_id, product, quality, shade, pack_size, quantity, position)
  select v_id, i->>'product', i->>'quality', i->>'shade', i->>'packSize', (i->>'quantity')::int, t.ord
  from jsonb_array_elements(p_items) with ordinality as t(i, ord);
  return v_id;
end $$;
revoke execute on function public.create_order(public.delivery_type, text, jsonb, jsonb) from public, anon;
grant execute on function public.create_order(public.delivery_type, text, jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
