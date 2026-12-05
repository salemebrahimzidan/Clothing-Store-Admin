-- Shipping prices entered in the admin panel. The storefront reads the same
-- rows, and the order function charges the fee on the server, so a customer
-- cannot change it from the browser.
-- Safe to run more than once. It only adds things; no existing row is changed.

-- 1) Prices table ------------------------------------------------------------
create table if not exists public.shipping_rates (
  id uuid primary key default gen_random_uuid(),
  governorate text not null,
  center text not null default '',
  fee numeric(10, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipping_rates_governorate_len check (char_length(btrim(governorate)) between 1 and 80),
  constraint shipping_rates_center_len check (char_length(center) <= 80),
  constraint shipping_rates_fee_nonnegative check (fee >= 0),
  constraint shipping_rates_place_key unique (governorate, center)
);

create index if not exists shipping_rates_governorate_idx on public.shipping_rates (governorate);

drop trigger if exists shipping_rates_touch_updated_at on public.shipping_rates;
create trigger shipping_rates_touch_updated_at
before update on public.shipping_rates
for each row execute function public.touch_updated_at();

revoke all on table public.shipping_rates from anon, authenticated;
grant select on table public.shipping_rates to anon, authenticated;
grant insert, update, delete on table public.shipping_rates to authenticated;

alter table public.shipping_rates enable row level security;

drop policy if exists shipping_rates_select on public.shipping_rates;
create policy shipping_rates_select
on public.shipping_rates
for select
to anon, authenticated
using (true);

drop policy if exists shipping_rates_admin_write on public.shipping_rates;
create policy shipping_rates_admin_write
on public.shipping_rates
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 2) Fee saved on each order (empty for older orders) -----------------------
alter table public.orders add column if not exists shipping_fee numeric(10, 2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_shipping_fee_nonnegative') then
    alter table public.orders
      add constraint orders_shipping_fee_nonnegative check (shipping_fee is null or shipping_fee >= 0);
  end if;
end $$;

-- 3) Checkout with shipping ---------------------------------------------------
-- Runs the existing create_store_order unchanged (prices, stock, blocked
-- accounts), then adds the fee for the governorate and center from the table:
-- the center's own price first, then the governorate's general price.
create or replace function public.create_store_order_v2(
  p_customer_name text,
  p_email text,
  p_phone text,
  p_address text,
  p_city text,
  p_notes text,
  p_items jsonb,
  p_center text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_order uuid;
  v_fee numeric(10, 2);
begin
  new_order := public.create_store_order(
    p_customer_name, p_email, p_phone, p_address, p_city, null, p_notes, p_items
  );

  select r.fee into v_fee
  from public.shipping_rates r
  where r.governorate = btrim(coalesce(p_city, ''))
    and r.center in (btrim(coalesce(p_center, '')), '')
  order by (r.center = '') asc
  limit 1;

  if v_fee is not null then
    update public.orders
    set shipping_fee = v_fee,
        total = total + v_fee
    where id = new_order;
  end if;

  return new_order;
end;
$$;

revoke all on function public.create_store_order_v2(text, text, text, text, text, text, jsonb, text) from public, anon;
grant execute on function public.create_store_order_v2(text, text, text, text, text, text, jsonb, text) to authenticated;

notify pgrst, 'reload schema';

-- Check: table readable, column present, function callable by customers only.
select
  to_regclass('public.shipping_rates') is not null as table_ok,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'shipping_fee') as column_ok,
  has_function_privilege('anon', 'public.create_store_order_v2(text, text, text, text, text, text, jsonb, text)', 'execute') as anon_can_order,
  has_function_privilege('authenticated', 'public.create_store_order_v2(text, text, text, text, text, text, jsonb, text)', 'execute') as customer_can_order;
