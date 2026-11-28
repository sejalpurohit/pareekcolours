-- One snapshot of ordered packaging requirements, grouped by the exact saved
-- product/options. No stock, order status or historical item is changed.
create or replace function public.production_data(
  p_product text default null,
  p_quality text default null,
  p_no_quality boolean default false,
  p_statuses public.order_status[] default array['created', 'confirmed', 'in_production']::public.order_status[],
  p_from timestamptz default null,
  p_to_exclusive timestamptz default null,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  selected_product text := case when p_product is null then null else btrim(p_product) end;
  selected_quality text := case when p_quality is null then null else btrim(p_quality) end;
  without_quality boolean := coalesce(p_no_quality, false);
  search_term text := nullif(lower(btrim(p_search)), '');
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (selected_product is not null and (char_length(selected_product) < 1 or char_length(selected_product) > 100))
    or (selected_quality is not null and (char_length(selected_quality) < 1 or char_length(selected_quality) > 100))
    or char_length(search_term) > 100 then
    raise exception 'Invalid production filter' using errcode = '22023';
  end if;
  if (selected_quality is not null or without_quality) and selected_product is null then
    raise exception 'Choose a product before filtering by quality' using errcode = '22023';
  end if;
  if selected_quality is not null and without_quality then
    raise exception 'Choose a quality or no quality, not both' using errcode = '22023';
  end if;
  if p_statuses is null or cardinality(p_statuses) < 1 or cardinality(p_statuses) > 7
    or array_position(p_statuses, null) is not null then
    raise exception 'Choose valid production statuses' using errcode = '22023';
  end if;
  if (p_from is not null and not isfinite(p_from))
    or (p_to_exclusive is not null and not isfinite(p_to_exclusive))
    or (p_from is not null and p_to_exclusive is not null and p_from >= p_to_exclusive) then
    raise exception 'Choose a valid production date range' using errcode = '22023';
  end if;

  with filtered as materialized (
    select item.product, item.quality, item.shade, item.pack_size, item.quantity,
      placed.order_id, placed.created_at, placed.status,
      owner.id as placed_by, owner.full_name, owner.role
    from public.order_items as item
    join public.orders as placed on placed.order_id = item.order_id
    join public.users as owner on owner.id = placed.placed_by
    where placed.status = any(p_statuses)
      and (selected_product is null or item.product = selected_product)
      and (selected_quality is null or item.quality = selected_quality)
      and (not without_quality or item.quality is null)
      and (p_from is null or placed.created_at >= p_from)
      and (p_to_exclusive is null or placed.created_at < p_to_exclusive)
      and (search_term is null
        or strpos(lower(item.product), search_term) > 0
        or strpos(lower(coalesce(item.quality, '')), search_term) > 0
        or strpos(lower(coalesce(item.shade, '')), search_term) > 0
        or strpos(lower(item.pack_size), search_term) > 0
        or strpos(lower(placed.order_id), search_term) > 0
        or strpos(lower(owner.full_name), search_term) > 0)
  ), per_order as (
    select product, quality, shade, pack_size, order_id, created_at, status,
      placed_by, full_name, role, sum(quantity)::bigint as packs
    from filtered
    group by product, quality, shade, pack_size, order_id, created_at, status,
      placed_by, full_name, role
  ), grouped as (
    select product, quality, shade, pack_size, sum(packs)::bigint as packs,
      count(*) as order_count, count(distinct placed_by) as account_count,
      jsonb_agg(jsonb_build_object(
        'orderId', order_id, 'createdAt', created_at, 'status', status,
        'placedBy', jsonb_build_object('id', placed_by, 'fullName', full_name, 'role', role),
        'packs', packs
      ) order by created_at desc, order_id) as orders
    from per_order
    group by product, quality, shade, pack_size
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'orderCount', (select count(distinct order_id) from filtered),
      'productCount', (select count(distinct product) from filtered),
      'totalPacks', (select coalesce(sum(quantity), 0) from filtered),
      'groupCount', (select count(*) from grouped),
      'accountCount', (select count(distinct placed_by) from filtered)
    ),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'product', product, 'quality', quality, 'shade', shade, 'packSize', pack_size,
      'packs', packs, 'orderCount', order_count, 'accountCount', account_count, 'orders', orders
    ) order by product, quality nulls first, shade nulls first, pack_size) from grouped), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.production_data(text, text, boolean, public.order_status[], timestamptz, timestamptz, text) from public, anon;
grant execute on function public.production_data(text, text, boolean, public.order_status[], timestamptz, timestamptz, text) to authenticated;

notify pgrst, 'reload schema';
