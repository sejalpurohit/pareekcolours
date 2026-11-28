-- Dependent production-quality choices come from the selected product's saved
-- order items, including historic labels and the absence of quality (NULL).
create or replace function public.order_product_qualities(p_product text)
returns text[]
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  selected_product text := btrim(p_product);
  qualities text[];
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if selected_product is null or char_length(selected_product) < 1 or char_length(selected_product) > 100 then
    raise exception 'Choose a valid product' using errcode = '22023';
  end if;

  select coalesce(array_agg(names.quality order by names.quality nulls first), array[]::text[])
    into qualities
    from (
      select distinct item.quality
      from public.order_items as item
      where item.product = selected_product
    ) as names;
  return qualities;
end;
$$;

revoke all on function public.order_product_qualities(text) from public, anon;
grant execute on function public.order_product_qualities(text) to authenticated;

notify pgrst, 'reload schema';
