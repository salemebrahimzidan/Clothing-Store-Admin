-- Orders require a customer account: visitors (anon) can no longer place
-- orders. Signed-in customers keep access, and create_store_order already
-- stores auth.uid() on the order so it appears in their account.
-- No data is changed.

revoke execute on function public.create_store_order(text, text, text, text, text, text, text, jsonb) from anon;
grant execute on function public.create_store_order(text, text, text, text, text, text, text, jsonb) to authenticated;

comment on function public.create_store_order(text, text, text, text, text, text, text, jsonb) is
  'Customer checkout (signed-in accounts only). Price and stock come from the database.';

-- Check: anon must be false, authenticated true.
select
  has_function_privilege('anon', 'public.create_store_order(text, text, text, text, text, text, text, jsonb)', 'execute') as anon_can_order,
  has_function_privilege('authenticated', 'public.create_store_order(text, text, text, text, text, text, text, jsonb)', 'execute') as customer_can_order;
