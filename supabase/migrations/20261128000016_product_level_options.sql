-- Quality, shade and packing are independent lists assigned to the product.
-- Keep the existing JSON/API shape and submitted order snapshots intact.
begin;

create function public.normalize_product_variants(p_variants jsonb)
returns jsonb language sql immutable strict set search_path = '' as $function$
  with variants as (
    select value as variant, ordinality as variant_order
    from jsonb_array_elements(p_variants) with ordinality
  ), shades as (
    select coalesce(jsonb_agg(value order by variant_order, option_order), '[]'::jsonb) as values
    from (
      select distinct on (shade.value) shade.value, variant_order, shade.ordinality as option_order
      from variants cross join lateral jsonb_array_elements(variant->'shades') with ordinality shade
      order by shade.value, variant_order, shade.ordinality
    ) first_labels
  ), packs as (
    select coalesce(jsonb_agg(value order by variant_order, option_order), '[]'::jsonb) as values
    from (
      select distinct on (pack.value) pack.value, variant_order, pack.ordinality as option_order
      from variants cross join lateral jsonb_array_elements(variant->'packSizes') with ordinality pack
      order by pack.value, variant_order, pack.ordinality
    ) first_labels
  )
  select jsonb_agg(variant || jsonb_build_object('shades', shades.values, 'packSizes', packs.values) order by variant_order)
  from variants cross join shades cross join packs;
$function$;
revoke execute on function public.normalize_product_variants(jsonb) from public, anon;
grant execute on function public.normalize_product_variants(jsonb) to authenticated, service_role;

-- Do not truncate selections if a legacy configuration's combined list is too
-- large. The entire migration rolls back with a clear validation failure.
do $validation$
begin
  if exists (
    select 1 from public.catalog
    where type = 'product' and variants is not null
      and not public.valid_product_variants(public.normalize_product_variants(variants))
  ) then
    raise exception 'Product-level shade and pack-size lists must contain at most 500 choices each'
      using errcode = '22023';
  end if;
end $validation$;

-- Each existing option remains selected, with exact spelling and first-use
-- order. Only configured product JSON changes; metadata and history do not.
update public.catalog
set variants = public.normalize_product_variants(variants)
where type = 'product' and variants is not null
  and variants is distinct from public.normalize_product_variants(variants);

alter table public.catalog add constraint catalog_product_shared_options_check
  check (variants is null or variants = public.normalize_product_variants(variants));

-- Older API clients can still submit the existing shape. Save one union of
-- product shades/packs and validate every selected master in the same transaction.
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
  p_variants := public.normalize_product_variants(p_variants);
  if not public.valid_product_variants(p_variants) then
    raise exception 'product_options_too_many_choices' using errcode = '22023';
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

-- The existing address-aware create_order function continues to validate each
-- quality against the product's now-shared shade/packing lists atomically.
notify pgrst, 'reload schema';
commit;
