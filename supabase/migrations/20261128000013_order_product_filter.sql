-- Production filtering uses submitted product-name snapshots, including renamed
-- or deleted catalog products. The index also supports the orders inner embed.
create index if not exists order_items_product_order_id_idx
  on public.order_items (product, order_id);

create or replace function public.order_product_names()
returns text[]
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  products text[];
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(array_agg(names.product order by names.product), array[]::text[])
    into products
    from (select distinct item.product from public.order_items as item) as names;
  return products;
end;
$$;

revoke all on function public.order_product_names() from public, anon;
grant execute on function public.order_product_names() to authenticated;

notify pgrst, 'reload schema';
