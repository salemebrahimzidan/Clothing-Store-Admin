-- Read-only checks for the Clothing Store Admin schema.
-- Safe to run after the migration. This file does not insert, update, or delete.

select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class as c
join pg_namespace as n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('products', 'product_stock', 'orders', 'order_items', 'profiles')
order by c.relname;

select
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type
from information_schema.table_constraints as tc
where tc.table_schema = 'public'
  and tc.table_name in ('products', 'product_stock', 'orders', 'order_items', 'profiles')
order by tc.table_name, tc.constraint_type, tc.constraint_name;

select schemaname, tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

select
  users.id,
  users.email,
  users.email_confirmed_at is not null as email_confirmed,
  profiles.role
from auth.users as users
left join public.profiles as profiles on profiles.id = users.id
where lower(users.email) = 'salemmoslem165@gmail.com';
