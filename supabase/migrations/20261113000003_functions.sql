-- Creates an order + items atomically; caller = logged-in dealer/salesman. Returns the new order_id.
create function public.create_order(p_delivery_type public.delivery_type, p_remark text, p_items jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  text;
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_bad text;
begin
  if not exists (select 1 from public.users where id = v_uid and deleted_at is null and role in ('dealer','salesman')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if p_delivery_type is null or char_length(coalesce(p_remark, '')) > 1000 then
    raise exception 'invalid_order' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) is distinct from 'object'
        or jsonb_typeof(i->'product') is distinct from 'string'
        or jsonb_typeof(i->'shade') is distinct from 'string'
        or jsonb_typeof(i->'packSize') is distinct from 'string'
        or jsonb_typeof(i->'quantity') is distinct from 'number'
        or (i->>'quantity')::numeric <> trunc((i->>'quantity')::numeric)
        or (i->>'quantity')::numeric not between 1 and 100000) then
    raise exception 'invalid_quantity' using errcode = '22023';
  end if;
  -- every product/shade/pack size must be a non-deleted catalogue item of the right type
  select coalesce(i->>'product', '?') into v_bad from jsonb_array_elements(p_items) i
   where not exists (select 1 from public.catalog c where c.type='product'   and c.deleted_at is null and c.name = i->>'product')
      or not exists (select 1 from public.catalog c where c.type='shade'     and c.deleted_at is null and c.name = i->>'shade')
      or not exists (select 1 from public.catalog c where c.type='pack_size' and c.deleted_at is null and c.name = i->>'packSize')
   limit 1;
  if v_bad is not null then
    raise exception 'item_unavailable' using errcode = '22023';
  end if;
  loop
    v_id := 'ORD-' || (select string_agg(substr(v_alphabet, 1 + floor(random() * char_length(v_alphabet))::int, 1), '')
                         from generate_series(1, 6));
    begin
      insert into public.orders (order_id, placed_by, delivery_type, remark)
      values (v_id, v_uid, p_delivery_type, nullif(trim(p_remark), ''));
      exit;
    exception when unique_violation then
      -- extremely rare: try another id
    end;
  end loop;
  insert into public.order_items (order_id, product, shade, pack_size, quantity, position)
  select v_id, i->>'product', i->>'shade', i->>'packSize', (i->>'quantity')::int, t.ord
    from jsonb_array_elements(p_items) with ordinality as t(i, ord);
  return v_id;
end $$;
revoke execute on function public.create_order(public.delivery_type, text, jsonb) from public, anon;
grant  execute on function public.create_order(public.delivery_type, text, jsonb) to authenticated;
-- Dashboard counts (admin only; RLS applies because it is security invoker).
create function public.order_status_counts() returns table (status public.order_status, count bigint)
language sql stable security invoker set search_path = '' as
$$ select o.status, count(*) from public.orders o group by o.status $$;
grant execute on function public.order_status_counts() to authenticated;

revoke execute on function public.order_status_counts() from public, anon;
