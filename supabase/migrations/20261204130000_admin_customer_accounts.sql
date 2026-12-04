-- Admins can list customer accounts (not only customers who ordered).
-- Name, phones and address live in each account's auth metadata, which the
-- browser cannot read for other users, so this read-only function returns
-- them to admins only. No data is changed.

create or replace function public.list_customer_accounts()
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
  last_sign_in_at timestamptz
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
    u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role = 'customer'
  order by p.created_at desc;
end;
$$;

revoke all on function public.list_customer_accounts() from public, anon;
grant execute on function public.list_customer_accounts() to authenticated;

comment on function public.list_customer_accounts() is
  'Admin only: customer accounts with the details they saved (name, phones, address).';
