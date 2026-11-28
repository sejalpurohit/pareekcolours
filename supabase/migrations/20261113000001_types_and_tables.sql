create type public.user_role       as enum ('admin','dealer','salesman');
create type public.order_status    as enum ('created','confirmed','in_production','in_transit','delivered','completed','cancelled');
create type public.delivery_type   as enum ('direct_delivery','transport');
create type public.catalog_type    as enum ('product','shade','pack_size');
create type public.whatsapp_status as enum ('not_sent','waiting','sent','failed');
create type public.whatsapp_mode   as enum ('off','free_only','always');

create table public.users (
  id                     uuid primary key references auth.users(id) on delete restrict,
  email                  text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name              text not null check (char_length(trim(full_name)) between 1 and 100),
  role                   public.user_role not null,
  details                text check (details is null or char_length(details) <= 200),   -- optional free text: firm, phone… [Owner]
  deleted_at             timestamptz,          -- set = inactive and deleted [Owner]
  push_devices           jsonb not null default '[]'::jsonb,
  notifications_seen_at  timestamptz not null default now(),
  created_at             timestamptz not null default now()
);
create table public.catalog (
  id          uuid primary key default gen_random_uuid(),
  type        public.catalog_type not null,
  name        text not null check (char_length(trim(name)) between 1 and 100),
  sort_order  int not null default 0,
  deleted_at  timestamptz,                  -- set = deleted
  created_at  timestamptz not null default now()
);
create unique index catalog_unique_live_name on public.catalog (type, lower(name)) where deleted_at is null;
create table public.orders (
  order_id             text primary key check (order_id ~ '^ORD-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$'),
  placed_by            uuid not null references public.users(id),
  status               public.order_status not null default 'created',
  created_at           timestamptz not null default now(),
  delivery_type        public.delivery_type not null,
  remark               text check (remark is null or char_length(remark) <= 1000),
  status_changed_at    timestamptz,
  status_changed_by    uuid references public.users(id),
  whatsapp_status      public.whatsapp_status not null default 'not_sent',
  whatsapp_message_id  text,
  whatsapp_error       text
);
create index orders_by_person on public.orders (placed_by, created_at desc);
create index orders_by_status on public.orders (status, created_at desc);
create index orders_waiting   on public.orders (created_at) where whatsapp_status = 'waiting';
create table public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   text not null references public.orders(order_id) on delete cascade,
  product    text not null check (char_length(trim(product))   between 1 and 100),
  shade      text not null check (char_length(trim(shade))     between 1 and 100),
  pack_size  text not null check (char_length(trim(pack_size)) between 1 and 100),
  quantity   int  not null check (quantity between 1 and 100000),
  position   int  not null
);
create index order_items_by_order on public.order_items (order_id, position);
create table public.settings (
  id                     boolean primary key default true check (id),   -- exactly one row
  whatsapp_mode          public.whatsapp_mode not null default 'free_only',
  admin_whatsapp_number  text check (admin_whatsapp_number is null or admin_whatsapp_number ~ '^\+91[6-9][0-9]{9}$'),
  admin_opted_in_at      timestamptz,
  last_admin_hi_at       timestamptz,
  free_messages_month    text,          -- 'YYYY-MM' in IST
  free_messages_count    int not null default 0
);
