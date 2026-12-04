-- Link the approved manager to the admin role.
-- Safe to re-run. Does not create an Auth user, does not set a password,
-- and only links an account whose email is already confirmed.
-- Run from the Supabase SQL Editor (database owner) after the account exists.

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
    raise notice 'ADMIN_AUTH_USER_MISSING_OR_UNCONFIRMED';
  else
    raise notice 'ADMIN_PROFILE_LINKED %', linked_id;
  end if;
end;
$$;
