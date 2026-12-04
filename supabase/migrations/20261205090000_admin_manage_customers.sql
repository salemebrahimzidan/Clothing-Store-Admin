-- Admins can block a customer and edit a customer's saved details.
--
-- * profiles.blocked: customers can read but never write profiles (only
--   SELECT is granted), so they cannot unblock themselves.
-- * A blocked customer cannot sign in (auth ban) and cannot place orders
--   (checked again on every order insert, for sessions that were already open).
-- * Both functions run for admins only and only touch customer accounts,
--   never admins. Existing rows keep blocked = false.

alter table public.profiles
  add column if not exists blocked boolean not null default false,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text;

alter table public.profiles
  drop constraint if exists profiles_blocked_reason_len;
alter table public.profiles
  add constraint profiles_blocked_reason_len
  check (blocked_reason is null or char_length(blocked_reason) <= 300);

-- Orders from a blocked account are refused, even with an open session.
create or replace function public.refuse_blocked_orders()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.profiles
    where id = coalesce(new.user_id, auth.uid())
      and blocked
  ) then
    raise exception 'account_blocked';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_refuse_blocked on public.orders;
create trigger orders_refuse_blocked
before insert on public.orders
for each row execute function public.refuse_blocked_orders();

-- Block or unblock a customer.
create or replace function public.admin_set_customer_blocked(
  p_user_id uuid,
  p_blocked boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_allowed';
  end if;
  if p_reason is not null and char_length(p_reason) > 300 then
    raise exception 'reason_too_long';
  end if;

  update public.profiles
  set blocked = p_blocked,
      blocked_at = case when p_blocked then now() else null end,
      blocked_reason = case when p_blocked then nullif(btrim(p_reason), '') else null end
  where id = p_user_id
    and role = 'customer';

  if not found then
    raise exception 'customer_not_found';
  end if;

  -- The auth ban stops new sign-ins and session refreshes.
  update auth.users
  set banned_until = case when p_blocked then 'infinity'::timestamptz else null end
  where id = p_user_id;
end;
$$;

-- Edit the details a customer saved (name, phones, city, address).
create or replace function public.admin_update_customer(
  p_user_id uuid,
  p_full_name text,
  p_phone text,
  p_phone2 text,
  p_city text,
  p_address text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_allowed';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and role = 'customer') then
    raise exception 'customer_not_found';
  end if;
  if p_full_name is null or char_length(btrim(p_full_name)) not between 1 and 200 then
    raise exception 'customer_name_required';
  end if;
  if nullif(btrim(p_phone), '') is not null and btrim(p_phone) !~ '^\+?[0-9 ()-]{6,32}$' then
    raise exception 'phone_required';
  end if;
  if nullif(btrim(p_phone2), '') is not null and btrim(p_phone2) !~ '^\+?[0-9 ()-]{6,32}$' then
    raise exception 'phone_required';
  end if;
  if char_length(coalesce(p_city, '')) > 120 or char_length(coalesce(p_address, '')) > 500 then
    raise exception 'address_required';
  end if;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
    'full_name', btrim(p_full_name),
    'phone', coalesce(btrim(p_phone), ''),
    'phone2', coalesce(btrim(p_phone2), ''),
    'city', coalesce(btrim(p_city), ''),
    'address', coalesce(btrim(p_address), '')
  )
  where id = p_user_id;
end;
$$;

-- The customer list now also says who is blocked.
drop function if exists public.list_customer_accounts();
create function public.list_customer_accounts()
returns table (
  id uuid,
  email text,
  full_name text,
  phone text,
  phone2 text,
  city text,
  address text,
  created_at timestamptz,
  confirmed boolean,
  last_sign_in_at timestamptz,
  blocked boolean,
  blocked_reason text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_allowed';
  end if;

  return query
  select
    p.id,
    coalesce(p.email, u.email)::text,
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'phone'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'phone2'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'city'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'address'), ''),
    p.created_at,
    u.email_confirmed_at is not null,
    u.last_sign_in_at,
    p.blocked,
    p.blocked_reason
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role = 'customer'
  order by p.created_at desc;
end;
$$;

revoke all on function public.refuse_blocked_orders() from public, anon, authenticated;
revoke all on function public.admin_set_customer_blocked(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_customer_blocked(uuid, boolean, text) to authenticated;
revoke all on function public.admin_update_customer(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.admin_update_customer(uuid, text, text, text, text, text) to authenticated;
revoke all on function public.list_customer_accounts() from public, anon;
grant execute on function public.list_customer_accounts() to authenticated;

-- Check: visitors cannot call the admin functions.
select
  has_function_privilege('anon', 'public.admin_set_customer_blocked(uuid, boolean, text)', 'execute') as anon_can_block,
  has_function_privilege('anon', 'public.admin_update_customer(uuid, text, text, text, text, text)', 'execute') as anon_can_edit,
  (select count(*) from public.profiles where blocked) as blocked_now;
