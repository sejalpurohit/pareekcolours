-- Save the dealer/salesman's confirmed final destination with each new order.
-- Historical orders retain a null address; product and order-item data is unchanged.
begin;

create function public.valid_delivery_address(p_address jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  field text;
begin
  if jsonb_typeof(p_address) is distinct from 'object' then return false; end if;
  if p_address - array['line1', 'line2', 'pincode', 'city', 'state', 'country']::text[] <> '{}'::jsonb then return false; end if;
  foreach field in array array['line1', 'line2', 'pincode', 'city', 'state', 'country'] loop
    if jsonb_typeof(p_address->field) is distinct from 'string' then return false; end if;
  end loop;
  if char_length(p_address->>'line1') not between 1 and 200
     or char_length(p_address->>'line2') > 200
     or char_length(p_address->>'city') not between 1 and 100
     or p_address->>'pincode' !~ '^[1-9][0-9]{5}$'
     or p_address->>'country' <> 'IN' then return false; end if;
  foreach field in array array['line1', 'line2', 'pincode', 'city', 'state'] loop
    if p_address->>field <> regexp_replace(p_address->>field, '^\s+|\s+$', '', 'g') then return false; end if;
  end loop;
  -- Kept in sync with the reviewed India-only dropdown in shared/india-address.ts.
  return p_address->>'state' = any(array[
    'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam',
    'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
    'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh',
    'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
    'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
    'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
  ]::text[]);
end $$;
revoke execute on function public.valid_delivery_address(jsonb) from public, anon;
grant execute on function public.valid_delivery_address(jsonb) to authenticated, service_role;

alter table public.orders add column delivery_address jsonb;
alter table public.orders add constraint orders_delivery_address_check
  check (delivery_address is null or public.valid_delivery_address(delivery_address));

-- Remove the old signature: a caller cannot bypass the new address requirement.
drop function public.create_order(public.delivery_type, text, jsonb);

create function public.create_order(p_delivery_type public.delivery_type, p_remark text, p_items jsonb, p_delivery_address jsonb)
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
  if not exists (select 1 from public.users where id = v_uid and deleted_at is null and role in ('dealer', 'salesman')) then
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

-- Existing status-only update grants keep the destination snapshot immutable.
notify pgrst, 'reload schema';
commit;
