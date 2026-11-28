-- Reuse existing product labels as master qualities without changing products,
-- deleted shade/packing choices, accounts, or historical order snapshots.
begin;

insert into public.catalog (type, name)
select 'quality'::public.catalog_type, source.name
from (
  select distinct on (lower(variant->>'quality')) variant->>'quality' as name
  from public.catalog product
  cross join lateral jsonb_array_elements(product.variants) variant
  where product.type = 'product' and variant->>'quality' is not null
  order by lower(variant->>'quality'), variant->>'quality'
) source
where not exists (
  select 1 from public.catalog master
  where master.type = 'quality' and lower(master.name) = lower(source.name)
);

-- A product may select existing active master choices only. The row locks keep
-- a simultaneous master deletion from invalidating a product during its save.
-- This replaces the earlier implicit creation of shades and pack sizes.
create or replace function public.save_catalog_product(p_product_id uuid, p_name text, p_variants jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  product_id uuid;
  clean_name text := regexp_replace(btrim(p_name), '\s+', ' ', 'g');
  choice record;
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 100
     or not public.valid_product_variants(p_variants) then
    raise exception 'invalid_product_options' using errcode = '22023';
  end if;
  if p_variants is not null then
    for choice in
      select 'quality'::public.catalog_type as type, variant->>'quality' as name
      from jsonb_array_elements(p_variants) variant where variant->>'quality' is not null
      union
      select 'shade'::public.catalog_type, shade.value
      from jsonb_array_elements(p_variants) variant
      cross join lateral jsonb_array_elements_text(variant->'shades') shade
      union
      select 'pack_size'::public.catalog_type, pack.value
      from jsonb_array_elements(p_variants) variant
      cross join lateral jsonb_array_elements_text(variant->'packSizes') pack
    loop
      perform 1 from public.catalog
      where type = choice.type and deleted_at is null and lower(name) = lower(choice.name) for share;
      if not found then raise exception 'master_item_unavailable' using errcode = '22023'; end if;
    end loop;
  end if;
  if p_product_id is null then
    insert into public.catalog (type, name, variants) values ('product', clean_name, p_variants)
    returning id into product_id;
  else
    update public.catalog set name = clean_name, variants = p_variants
    where id = p_product_id and type = 'product' and deleted_at is null
    returning id into product_id;
    if not found then raise exception 'product_unavailable' using errcode = '22023'; end if;
  end if;
  return product_id;
end $$;
revoke execute on function public.save_catalog_product(uuid, text, jsonb) from public, anon;
grant execute on function public.save_catalog_product(uuid, text, jsonb) to authenticated;

-- Keep the existing order transaction and snapshot behavior. Named qualities
-- now obey the same active master rules already used for shades and pack sizes.
create or replace function public.create_order(p_delivery_type public.delivery_type, p_remark text, p_items jsonb)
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
begin
  if not exists (select 1 from public.users where id = v_uid and deleted_at is null and role in ('dealer', 'salesman')) then
    raise exception 'not_allowed' using errcode = '42501';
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

    if v_product.variants is null then
      if v_quality is not null then raise exception 'item_unavailable' using errcode = '22023'; end if;
      perform 1 from public.catalog where type = 'shade' and deleted_at is null and name = v_shade for share;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      perform 1 from public.catalog where type = 'pack_size' and deleted_at is null and name = v_item->>'packSize' for share;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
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
      insert into public.orders (order_id, placed_by, delivery_type, remark)
      values (v_id, v_uid, p_delivery_type, nullif(trim(p_remark), ''));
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
revoke execute on function public.create_order(public.delivery_type, text, jsonb) from public, anon;
grant execute on function public.create_order(public.delivery_type, text, jsonb) to authenticated;


commit;
