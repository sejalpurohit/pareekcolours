-- Service-role-only operations. Row locks prevent concurrent notifications from
-- exceeding the free allowance or sending the same pending alert twice.
create function public.claim_whatsapp_orders(p_order_ids text[], p_now timestamptz, p_claim_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.settings%rowtype;
  v_ids text[];
  v_month text := to_char(p_now at time zone 'Asia/Kolkata', 'YYYY-MM');
  v_action text;
begin
  select * into s from public.settings where id = true for update;
  if not found then raise exception 'settings_not_initialized'; end if;
  select array_agg(order_id order by created_at) into v_ids from public.orders
    where order_id = any(p_order_ids) and whatsapp_status in ('not_sent','waiting') and whatsapp_message_id is null;
  if coalesce(array_length(v_ids, 1), 0) = 0 then return jsonb_build_object('action','skip','orderIds','[]'::jsonb); end if;
  if s.whatsapp_mode = 'off' or s.admin_opted_in_at is null or s.admin_whatsapp_number is null then
    update public.orders set whatsapp_status = 'not_sent' where order_id = any(v_ids);
    return jsonb_build_object('action','skip','orderIds',v_ids);
  end if;
  if s.free_messages_month is distinct from v_month then
    s.free_messages_count := 0;
    update public.settings set free_messages_month = v_month, free_messages_count = 0 where id = true;
  end if;
  if s.last_admin_hi_at is not null and s.last_admin_hi_at <= p_now and p_now - s.last_admin_hi_at < interval '23 hours 50 minutes' and s.free_messages_count < 1000 then
    v_action := 'send_text';
    -- Reserve before the network request. Failed/ambiguous requests keep their
    -- reservation: undercounting must never accidentally activate paid usage.
    update public.settings set free_messages_count = free_messages_count + 1 where id = true;
  elsif s.whatsapp_mode = 'free_only' then
    update public.orders set whatsapp_status = 'waiting' where order_id = any(v_ids);
    return jsonb_build_object('action','queue','orderIds',v_ids);
  else
    v_action := 'send_template';
  end if;
  update public.orders set whatsapp_message_id = p_claim_id, whatsapp_error = null where order_id = any(v_ids);
  return jsonb_build_object('action',v_action,'orderIds',v_ids,'number',s.admin_whatsapp_number);
end $$;
revoke all on function public.claim_whatsapp_orders(text[], timestamptz, text) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_orders(text[], timestamptz, text) to service_role;

create function public.update_push_device(p_user_id uuid, p_endpoint text, p_device jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.users set push_devices =
    coalesce((select jsonb_agg(d) from jsonb_array_elements(push_devices) d where d->>'endpoint' <> p_endpoint), '[]'::jsonb)
    || case when p_device is null then '[]'::jsonb else jsonb_build_array(p_device) end
  where id = p_user_id and role = 'admin' and deleted_at is null;
end $$;
revoke all on function public.update_push_device(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.update_push_device(uuid, text, jsonb) to service_role;

create function public.record_admin_hi(p_at timestamptz, p_number text)
returns void language sql security definer set search_path = '' as $$
  update public.settings set last_admin_hi_at = p_at
  where id = true and admin_whatsapp_number = p_number and (last_admin_hi_at is null or last_admin_hi_at < p_at);
$$;
revoke all on function public.record_admin_hi(timestamptz, text) from public, anon, authenticated;
grant execute on function public.record_admin_hi(timestamptz, text) to service_role;
