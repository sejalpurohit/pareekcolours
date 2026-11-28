-- A worksheet quality that exactly repeats its product name is a typo:
-- that product has no quality. Keep all current shade and packing choices.
-- Historical orders and deleted catalog entries are left unchanged.
begin;

do $$
declare
  corrected_names text[];
begin
  -- A no-quality group cannot be mixed with named quality groups. Stop rather
  -- than merge or broaden any unexpected administrator-defined combinations.
  if exists (
    select 1 from public.catalog product
    where product.type = 'product' and product.deleted_at is null
      and jsonb_array_length(product.variants) > 1
      and exists (
        select 1 from jsonb_array_elements(product.variants) variant
        where variant->>'quality' = product.name
      )
  ) then
    raise exception 'A product with multiple quality groups repeats its product name; review its options before correcting the worksheet typo.';
  end if;

  with corrected as (
    update public.catalog product
    set variants = jsonb_set(product.variants, '{0,quality}', 'null'::jsonb)
    where product.type = 'product' and product.deleted_at is null
      and jsonb_array_length(product.variants) = 1
      and product.variants->0->>'quality' = product.name
    returning product.name
  )
  select coalesce(array_agg(name), '{}'::text[]) into corrected_names from corrected;

  -- These master entries came from the worksheet typo. Retain one if another
  -- product (including a deleted product) still references its quality name.
  update public.catalog master
  set deleted_at = now()
  where master.type = 'quality' and master.deleted_at is null
    and master.name = any(corrected_names)
    and not exists (
      select 1 from public.catalog product
      cross join lateral jsonb_array_elements(product.variants) variant
      where product.type = 'product'
        and lower(variant->>'quality') = lower(master.name)
    );
end $$;

commit;
