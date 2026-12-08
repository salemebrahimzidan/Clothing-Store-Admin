-- A visitor can place an order without an account. Signed-in customers still
-- get the order on their account (create_store_order stores auth.uid(), which
-- is null for a guest). Blocked accounts stay refused.

grant execute on function public.create_store_order(text, text, text, text, text, text, text, jsonb) to anon;

do $$
begin
  if to_regprocedure('public.create_store_order_v2(text, text, text, text, text, text, jsonb, text)') is not null then
    grant execute on function public.create_store_order_v2(text, text, text, text, text, text, jsonb, text) to anon;
  end if;
end $$;

comment on function public.create_store_order(text, text, text, text, text, text, text, jsonb) is
  'Store checkout for guests and signed-in customers. Price and stock come from the database.';
