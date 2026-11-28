-- Used only by the owner's command-line tool. Serializes concurrent deletes so
-- two invocations cannot both delete one of the last two active admins.
create function public.soft_delete_admin(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(726337493);
  if not exists (select 1 from public.users where id = p_user_id and role = 'admin' and deleted_at is null) then
    raise exception 'active_admin_not_found' using errcode = '22023';
  end if;
  if (select count(*) from public.users where role = 'admin' and deleted_at is null) <= 1 then
    raise exception 'cannot_delete_last_admin' using errcode = '22023';
  end if;
  update public.users set deleted_at = now() where id = p_user_id;
end $$;
revoke all on function public.soft_delete_admin(uuid) from public, anon, authenticated;
grant execute on function public.soft_delete_admin(uuid) to service_role;
