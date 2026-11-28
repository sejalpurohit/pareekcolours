-- Local development only. Never load demo credentials into production.
create extension if not exists pgcrypto with schema extensions;
do $$
declare
  v_id uuid; v_email text; v_role public.user_role; v_name text; i int;
  names text[] := array['Priya Mehta','Arjun Shah','Ramesh Patel','Neha Desai','Anita Shah','Vikram Singh','Deleted Dealer'];
  emails text[] := array['admin1@example.com','admin2@example.com','dealer1@example.com','dealer2@example.com','sales1@example.com','sales2@example.com','dealer3@example.com'];
begin
  for i in 1..7 loop
    v_id := ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
    v_email := emails[i]; v_name := names[i];
    v_role := case when i <= 2 then 'admin'::public.user_role when i in (5,6) then 'salesman'::public.user_role else 'dealer'::public.user_role end;
    insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
    values ('00000000-0000-0000-0000-000000000000',v_id,'authenticated','authenticated',v_email,extensions.crypt('localpass123',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}', '{}',now(),now(),'','','','');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(),v_id,v_id::text,jsonb_build_object('sub',v_id::text,'email',v_email,'email_verified',true),'email',now(),now(),now());
    insert into public.users (id,email,full_name,role,details,deleted_at,notifications_seen_at)
    values (v_id,v_email,v_name,v_role,case when i = 3 then 'Sharma Traders, 98765 43210' when i = 5 then 'Shah Paints, Pune' else null end,case when i = 7 then now() else null end,now()-interval '2 days');
  end loop;
end $$;
insert into public.catalog (type,name,sort_order) values
('product','Interior Emulsion',0),('product','Exterior Primer',0),('product','Premium Enamel',0),('product','Acrylic Distemper',0),('product','Wall Putty',0),
('shade','Ivory White',0),('shade','Sky Blue',0),('shade','White',0),('shade','Forest Green',0),('shade','Royal Blue',0),('shade','Almond',0),('shade','Rose Pink',0),('shade','Sunflower',0),('shade','Charcoal',0),('shade','Terracotta',0),('shade','Sea Mist',0),('shade','Pearl',0),('shade','Mint',0),('shade','Lavender',0),('shade','Sandalwood',0),
('pack_size','1 L',0),('pack_size','4 L',1),('pack_size','10 L',2),('pack_size','20 L',3)
on conflict (type, lower(name)) where deleted_at is null do nothing;

-- Sample products use explicit admin-selected options, just like the product form.
-- This only runs when creating/resetting the disposable local sample database.
update public.catalog product set variants = sample.variants
from (values
  ('Interior Emulsion', '[{"quality":null,"shades":["Ivory White","Sky Blue","Rose Pink"],"packSizes":["1 L","4 L","10 L","20 L"]}]'::jsonb),
  ('Exterior Primer', '[{"quality":null,"shades":["White"],"packSizes":["4 L","10 L","20 L"]}]'::jsonb),
  ('Premium Enamel', '[{"quality":null,"shades":["Forest Green","Royal Blue","White"],"packSizes":["1 L","4 L"]}]'::jsonb),
  ('Acrylic Distemper', '[{"quality":null,"shades":["Almond","Rose Pink","Sunflower"],"packSizes":["4 L","10 L","20 L"]}]'::jsonb),
  ('Wall Putty', '[{"quality":null,"shades":[],"packSizes":["10 L","20 L"]}]'::jsonb)
) as sample(name, variants)
where product.type = 'product' and product.name = sample.name;
insert into public.settings (id,whatsapp_mode) values (true,'free_only');
do $$
declare
  ids text[] := array['ORD-7K3F9Q','ORD-M4X8TB','ORD-Q8W2HZ','ORD-A5R6NT','ORD-B8H3WK','ORD-C2D6FP','ORD-E9G4JR','ORD-F3K7MS','ORD-G5N8PT','ORD-H6Q2VX'];
  states public.order_status[] := array['created','created','created','confirmed','in_production','in_production','in_transit','delivered','completed','cancelled']::public.order_status[];
  i int; v_id text;
begin
  for i in 1..10 loop
    v_id := ids[i];
    insert into public.orders (order_id,placed_by,status,created_at,delivery_type,remark,status_changed_at,status_changed_by)
    values (v_id,('00000000-0000-4000-8000-' || lpad((3 + (i % 4))::text,12,'0'))::uuid,states[i],now() - (i * interval '4 hours'),'transport',case when i=1 then 'Please arrange dispatch before Friday.' else null end,case when i>3 then now() - interval '1 hour' else null end,case when i>3 then '00000000-0000-4000-8000-000000000001'::uuid else null end);
    insert into public.order_items (order_id,product,shade,pack_size,quantity,position) values
    (v_id,'Interior Emulsion','Ivory White','4 L',10,1),
    (v_id,'Exterior Primer','White','20 L',5,2);
  end loop;
end $$;
