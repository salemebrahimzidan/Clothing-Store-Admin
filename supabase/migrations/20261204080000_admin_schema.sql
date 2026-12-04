-- Clothing Store Admin
-- Additive schema for the existing Supabase project.
-- Run as one transaction. Does not drop tables, does not edit existing rows,
-- and does not create an Auth user or store a password.
--
-- Tables: products, product_stock, orders, order_items, profiles.

-- ---------------------------------------------------------------------------
-- Shared triggers
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  name_ar text,
  price numeric(12, 2) not null,
  category text not null,
  description text not null default '',
  description_ar text,
  image text not null,
  sizes text[] not null default '{}',
  colors jsonb not null default '[]'::jsonb,
  featured boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_name_len check (char_length(btrim(name)) between 1 and 200),
  constraint products_slug_format check (slug is null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint products_name_ar_len check (name_ar is null or char_length(name_ar) <= 200),
  constraint products_description_ar_len check (
    description_ar is null or char_length(description_ar) <= 5000
  ),
  constraint products_price_nonnegative check (price >= 0),
  constraint products_category_known check (category in ('Women', 'Men')),
  constraint products_description_len check (char_length(description) <= 5000),
  constraint products_image_len check (char_length(btrim(image)) between 1 and 2000),
  constraint products_colors_array check (jsonb_typeof(colors) = 'array')
);

create index products_category_idx on public.products (category);
create index products_created_at_idx on public.products (created_at desc);
create index products_active_featured_idx on public.products (active, featured);

create or replace function public.validate_product_options()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  color_count integer;
  distinct_color_count integer;
  size_count integer;
  distinct_size_count integer;
begin
  select count(*), count(distinct value)
  into size_count, distinct_size_count
  from unnest(new.sizes) as value;

  if size_count <> distinct_size_count
     or exists (select 1 from unnest(new.sizes) as value where btrim(value) = '') then
    raise exception 'duplicate_or_blank_size';
  end if;

  select count(*), count(distinct entry->>'name')
  into color_count, distinct_color_count
  from jsonb_array_elements(new.colors) as entry;

  if color_count <> distinct_color_count then
    raise exception 'duplicate_color';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(new.colors) as entry
    where jsonb_typeof(entry) <> 'object'
       or char_length(btrim(coalesce(entry->>'name', ''))) = 0
  ) then
    raise exception 'color_name_required';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(new.colors) as entry
    where coalesce(entry->>'hex', '') <> ''
      and entry->>'hex' !~ '^#[0-9A-Fa-f]{6}$'
  ) then
    raise exception 'invalid_color_hex';
  end if;

  return new;
end;
$$;

create trigger products_validate_options
before insert or update of sizes, colors, name, image
on public.products
for each row execute function public.validate_product_options();

create trigger products_touch_updated_at
before update on public.products
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- product_stock
-- ---------------------------------------------------------------------------

create table public.product_stock (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  size text not null,
  color_name text not null,
  color_hex text,
  image text,
  quantity integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_stock_quantity_nonnegative check (quantity >= 0),
  constraint product_stock_size_len check (char_length(btrim(size)) between 1 and 40),
  constraint product_stock_color_len check (char_length(btrim(color_name)) between 1 and 80),
  constraint product_stock_hex_format check (
    color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'
  ),
  constraint product_stock_image_len check (
    image is null or char_length(btrim(image)) between 1 and 2000
  ),
  constraint product_stock_option_key unique (product_id, size, color_name)
);

create index product_stock_quantity_idx on public.product_stock (quantity);

create or replace function public.validate_stock_option()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  product_sizes text[];
  product_colors jsonb;
begin
  select sizes, colors
  into product_sizes, product_colors
  from public.products
  where id = new.product_id;

  if not found then
    raise exception 'product_not_found';
  end if;

  if not (new.size = any (product_sizes)) then
    raise exception 'size_not_on_product';
  end if;

  if not exists (
    select 1
    from jsonb_array_elements(product_colors) as entry
    where entry->>'name' = new.color_name
  ) then
    raise exception 'color_not_on_product';
  end if;

  return new;
end;
$$;

create trigger product_stock_validate_option
before insert or update of product_id, size, color_name
on public.product_stock
for each row execute function public.validate_stock_option();

create trigger product_stock_touch_updated_at
before update on public.product_stock
for each row execute function public.touch_updated_at();

create or replace function public.ensure_stock_matches_product()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.product_stock as stock
    where stock.product_id = new.id
      and (
        not (stock.size = any (new.sizes))
        or not exists (
          select 1
          from jsonb_array_elements(new.colors) as entry
          where entry->>'name' = stock.color_name
        )
      )
  ) then
    raise exception 'options_in_use';
  end if;

  return new;
end;
$$;

create trigger products_guard_stock_options
before update of sizes, colors
on public.products
for each row execute function public.ensure_stock_matches_product();

-- ---------------------------------------------------------------------------
-- orders / order_items
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  customer_name text not null,
  email text,
  phone text,
  address text not null,
  city text not null,
  postal_code text,
  status text not null default 'pending',
  total numeric(12, 2) not null default 0,
  notes text,
  stock_committed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_name_len check (char_length(btrim(customer_name)) between 1 and 200),
  constraint orders_email_len check (
    email is null or char_length(btrim(email)) between 3 and 320
  ),
  constraint orders_phone_len check (
    phone is null or char_length(btrim(phone)) between 1 and 32
  ),
  constraint orders_address_len check (char_length(btrim(address)) between 1 and 500),
  constraint orders_city_len check (char_length(btrim(city)) between 1 and 120),
  constraint orders_postal_len check (
    postal_code is null or char_length(btrim(postal_code)) between 1 and 32
  ),
  constraint orders_status_known check (
    status in ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')
  ),
  constraint orders_total_nonnegative check (total >= 0),
  constraint orders_notes_len check (notes is null or char_length(notes) <= 2000)
);

create index orders_status_idx on public.orders (status);
create index orders_created_at_idx on public.orders (created_at desc);
create index orders_email_idx on public.orders (lower(email));
create index orders_user_idx on public.orders (user_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  unit_price numeric(12, 2) not null,
  quantity integer not null,
  size text,
  color_name text,
  image text,
  created_at timestamptz not null default now(),
  constraint order_items_name_len check (char_length(btrim(product_name)) between 1 and 200),
  constraint order_items_price_nonnegative check (unit_price >= 0),
  constraint order_items_quantity_positive check (quantity between 1 and 20),
  constraint order_items_size_len check (
    size is null or char_length(btrim(size)) between 1 and 40
  ),
  constraint order_items_color_len check (
    color_name is null or char_length(btrim(color_name)) between 1 and 80
  ),
  constraint order_items_image_len check (
    image is null or char_length(btrim(image)) between 1 and 2000
  )
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create or replace function public.protect_order_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Maintenance and security-definer store checkout run as the function owner.
  -- API roles cannot mark stock as committed or forge an order owner.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status = 'pending';
    new.user_id = auth.uid();
    new.stock_committed = false;
    new.total = 0;
    return new;
  end if;

  new.stock_committed = old.stock_committed;

  if not public.is_admin() then
    raise exception 'order_update_forbidden';
  end if;

  return new;
end;
$$;

create trigger orders_protect_write
before insert or update on public.orders
for each row execute function public.protect_order_write();

create trigger orders_touch_updated_at
before update on public.orders
for each row execute function public.touch_updated_at();

create or replace function public.sync_stock_on_order_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  line record;
  updated_count integer;
begin
  if new.status is not distinct from old.status or old.stock_committed is not true then
    return new;
  end if;

  if old.status <> 'cancelled' and new.status = 'cancelled' then
    for line in
      select product_id, size, color_name, quantity
      from public.order_items
      where order_id = new.id
        and product_id is not null
    loop
      update public.product_stock
      set quantity = quantity + line.quantity
      where product_id = line.product_id
        and size is not distinct from line.size
        and color_name is not distinct from line.color_name;
    end loop;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    for line in
      select product_id, size, color_name, quantity
      from public.order_items
      where order_id = new.id
        and product_id is not null
    loop
      update public.product_stock
      set quantity = quantity - line.quantity
      where product_id = line.product_id
        and size is not distinct from line.size
        and color_name is not distinct from line.color_name
        and quantity >= line.quantity;

      get diagnostics updated_count = row_count;
      if updated_count = 0 then
        raise exception 'insufficient_stock_to_reopen';
      end if;
    end loop;
  end if;

  return new;
end;
$$;

create trigger orders_sync_stock
after update of status on public.orders
for each row execute function public.sync_stock_on_order_status();

create or replace function public.restore_stock_on_order_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  line record;
begin
  if old.stock_committed is not true or old.status = 'cancelled' then
    return old;
  end if;

  for line in
    select product_id, size, color_name, quantity
    from public.order_items
    where order_id = old.id
      and product_id is not null
  loop
    update public.product_stock
    set quantity = quantity + line.quantity
    where product_id = line.product_id
      and size is not distinct from line.size
      and color_name is not distinct from line.color_name;
  end loop;

  return old;
end;
$$;

create trigger orders_restore_stock_before_delete
before delete on public.orders
for each row execute function public.restore_stock_on_order_delete();

-- ---------------------------------------------------------------------------
-- profiles
-- Role changes are blocked for API sessions. Only the auth trigger, which
-- sets a transaction-local flag, or the migration below may assign admin.
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  role text not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_known check (role in ('admin', 'customer')),
  constraint profiles_email_len check (
    email is null or char_length(btrim(email)) between 3 and 320
  )
);

create unique index profiles_email_lower_key on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles as profile
    join auth.users as users on users.id = profile.id
    where profile.id = auth.uid()
      and profile.role = 'admin'
      and users.email_confirmed_at is not null
  );
$$;

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('app.allow_role_write', true) = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role = 'customer';
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'role_change_forbidden';
  end if;

  if new.email is distinct from old.email
     and current_setting('app.allow_email_sync', true) is distinct from 'on' then
    raise exception 'email_change_forbidden';
  end if;

  return new;
end;
$$;

create trigger profiles_protect_role
before insert or update on public.profiles
for each row execute function public.protect_profile_role();

create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Every signup is a customer. Admin is granted only by the explicit
  -- linking block below, run by the database owner after the account exists.
  perform set_config('app.allow_role_write', 'on', true);

  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'customer');

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.allow_email_sync', 'on', true);

  update public.profiles
  set email = new.email
  where id = new.id;

  return new;
end;
$$;

create trigger on_auth_user_email_updated
after update of email on auth.users
for each row execute function public.sync_profile_email();

-- Link the approved manager if the Auth account already exists.
-- This does not create the Auth user and does not set a password.
do $$
declare
  linked_id uuid;
begin
  perform set_config('app.allow_role_write', 'on', true);

  insert into public.profiles (id, email, role)
  select id, email, 'admin'
  from auth.users
  where lower(email) = 'salemmoslem165@gmail.com'
    and email_confirmed_at is not null
  on conflict (id) do update
    set role = excluded.role,
        email = excluded.email
  returning id into linked_id;

  if linked_id is null then
    raise notice 'ADMIN_AUTH_USER_MISSING';
  else
    raise notice 'ADMIN_PROFILE_LINKED %', linked_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storefront entry points. Prices and stock are taken from the database.
-- ---------------------------------------------------------------------------

create or replace function public.create_store_order(
  p_customer_name text,
  p_email text,
  p_phone text,
  p_address text,
  p_city text,
  p_postal_code text,
  p_notes text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_order_id uuid;
  item jsonb;
  ordered_product public.products%rowtype;
  stock_row public.product_stock%rowtype;
  item_quantity integer;
  line_total numeric(12, 2);
  order_total numeric(12, 2) := 0;
begin
  if p_customer_name is null or char_length(btrim(p_customer_name)) not between 1 and 200 then
    raise exception 'customer_name_required';
  end if;

  if p_phone is null or btrim(p_phone) !~ '^\+?[0-9 ()-]{6,32}$' then
    raise exception 'phone_required';
  end if;

  if p_email is not null and btrim(p_email) <> ''
     and btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'email_invalid';
  end if;

  if p_address is null or char_length(btrim(p_address)) not between 1 and 500 then
    raise exception 'address_required';
  end if;

  if p_city is null or char_length(btrim(p_city)) not between 1 and 120 then
    raise exception 'city_required';
  end if;

  if p_postal_code is not null and btrim(p_postal_code) <> '' and char_length(btrim(p_postal_code)) > 32 then
    raise exception 'postal_code_invalid';
  end if;

  if p_notes is not null and char_length(p_notes) > 2000 then
    raise exception 'notes_too_long';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'items_required';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as entry
    where jsonb_typeof(entry) <> 'object'
  ) then
    raise exception 'invalid_items';
  end if;

  insert into public.orders (
    user_id,
    customer_name,
    email,
    phone,
    address,
    city,
    postal_code,
    status,
    total,
    notes,
    stock_committed
  )
  values (
    auth.uid(),
    btrim(p_customer_name),
    nullif(lower(btrim(coalesce(p_email, ''))), ''),
    btrim(p_phone),
    btrim(p_address),
    btrim(p_city),
    nullif(btrim(coalesce(p_postal_code, '')), ''),
    'pending',
    0,
    nullif(btrim(coalesce(p_notes, '')), ''),
    true
  )
  returning id into new_order_id;

  for item in
    select entry
    from jsonb_array_elements(p_items) as entry
    order by entry->>'product_id', entry->>'size', entry->>'color_name'
  loop
    if coalesce(item->>'quantity', '') !~ '^[0-9]+$' then
      raise exception 'invalid_quantity';
    end if;

    item_quantity := (item->>'quantity')::integer;
    if item_quantity < 1 or item_quantity > 20 then
      raise exception 'invalid_quantity';
    end if;

    if coalesce(item->>'product_id', '') !~* '^[0-9a-f-]{36}$' then
      raise exception 'invalid_product';
    end if;

    select *
    into ordered_product
    from public.products
    where id = (item->>'product_id')::uuid
      and active = true
    for update;

    if not found then
      raise exception 'product_unavailable';
    end if;

    select *
    into stock_row
    from public.product_stock
    where product_id = ordered_product.id
      and size = item->>'size'
      and color_name = item->>'color_name'
    for update;

    if not found or stock_row.quantity < item_quantity then
      raise exception 'insufficient_stock';
    end if;

    update public.product_stock
    set quantity = quantity - item_quantity
    where id = stock_row.id;

    line_total := ordered_product.price * item_quantity;
    order_total := order_total + line_total;

    insert into public.order_items (
      order_id,
      product_id,
      product_name,
      unit_price,
      quantity,
      size,
      color_name,
      image
    )
    values (
      new_order_id,
      ordered_product.id,
      ordered_product.name,
      ordered_product.price,
      item_quantity,
      stock_row.size,
      stock_row.color_name,
      coalesce(stock_row.image, ordered_product.image)
    );
  end loop;

  update public.orders
  set total = order_total
  where id = new_order_id;

  return new_order_id;
end;
$$;

create or replace function public.list_product_availability(p_product_id uuid)
returns table (
  size text,
  color_name text,
  color_hex text,
  image text,
  in_stock boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    stock.size,
    stock.color_name,
    stock.color_hex,
    stock.image,
    stock.quantity > 0
  from public.product_stock as stock
  join public.products as product on product.id = stock.product_id
  where stock.product_id = p_product_id
    and product.active = true;
$$;

-- ---------------------------------------------------------------------------
-- Grants. RLS still applies to anon and authenticated.
-- ---------------------------------------------------------------------------

revoke all on table public.products from anon;
grant select on table public.products to anon;
grant select, insert, update, delete on table public.products to authenticated;

revoke all on table public.product_stock from anon;
revoke all on table public.product_stock from authenticated;
grant select, insert, update, delete on table public.product_stock to authenticated;

revoke all on table public.orders from anon;
revoke insert on table public.orders from authenticated;
grant select, update, delete on table public.orders to authenticated;

revoke all on table public.order_items from anon;
revoke insert, update, delete on table public.order_items from authenticated;
grant select on table public.order_items to authenticated;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

revoke truncate on table
  public.products,
  public.product_stock,
  public.orders,
  public.order_items,
  public.profiles
from anon, authenticated;

revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.validate_product_options() from public, anon, authenticated;
revoke all on function public.validate_stock_option() from public, anon, authenticated;
revoke all on function public.ensure_stock_matches_product() from public, anon, authenticated;
revoke all on function public.protect_order_write() from public, anon, authenticated;
revoke all on function public.sync_stock_on_order_status() from public, anon, authenticated;
revoke all on function public.restore_stock_on_order_delete() from public, anon, authenticated;
revoke all on function public.protect_profile_role() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_profile_email() from public, anon, authenticated;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.create_store_order(text, text, text, text, text, text, text, jsonb) from public;
grant execute on function public.create_store_order(text, text, text, text, text, text, text, jsonb) to anon, authenticated;

revoke all on function public.list_product_availability(uuid) from public;
grant execute on function public.list_product_availability(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.products enable row level security;
alter table public.product_stock enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.profiles enable row level security;

create policy products_select
on public.products
for select
to anon, authenticated
using (active = true or public.is_admin());

create policy products_admin_write
on public.products
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy product_stock_admin_all
on public.product_stock
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy orders_admin_all
on public.orders
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy orders_owner_select
on public.orders
for select
to authenticated
using (user_id is not null and user_id = auth.uid());

create policy order_items_admin_select
on public.order_items
for select
to authenticated
using (public.is_admin());

create policy order_items_owner_select
on public.order_items
for select
to authenticated
using (
  exists (
    select 1
    from public.orders
    where orders.id = order_items.order_id
      and orders.user_id = auth.uid()
  )
);

create policy profiles_select_self_or_admin
on public.profiles
for select
to authenticated
using (id = auth.uid() or public.is_admin());

comment on table public.products is 'Catalog products shared with the future storefront.';
comment on table public.product_stock is 'Exact quantities. Readable by admins only.';
comment on table public.orders is 'Customer orders. Non-admins can read only their own rows.';
comment on table public.order_items is 'Order line snapshots. No direct client inserts.';
comment on table public.profiles is 'Auth role mapping. Users cannot change role or email.';
comment on function public.create_store_order(text, text, text, text, text, text, text, jsonb) is
  'Guest or customer checkout. Price and stock come from the database.';
comment on function public.list_product_availability(uuid) is
  'Storefront availability without exposing exact quantities.';
