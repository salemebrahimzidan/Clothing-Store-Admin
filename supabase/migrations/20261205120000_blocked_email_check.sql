-- The store's sign-in and sign-up pages ask whether an email belongs to a
-- blocked customer, so the visitor sees "this account is blocked" instead of
-- "wrong password" or "already registered". It answers only true/false for
-- one exact email and never returns any account data. Admins are never
-- reported (only role = 'customer').

create or replace function public.is_email_blocked(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where lower(email) = lower(btrim(coalesce(p_email, '')))
      and role = 'customer'
      and blocked
  );
$$;

revoke all on function public.is_email_blocked(text) from public;
grant execute on function public.is_email_blocked(text) to anon, authenticated;

-- Check: nobody is blocked right now, so this is false.
select public.is_email_blocked('nobody@example.com') as unknown_email_blocked,
       (select count(*) from public.profiles where blocked) as blocked_now;
