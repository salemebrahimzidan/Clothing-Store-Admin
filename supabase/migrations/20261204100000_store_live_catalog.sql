-- Store <-> admin live connection. Additive only: no data is changed.
--
-- 1. list_catalog_availability(): one row per active product saying whether
--    any size/colour option has stock. Quantities are never exposed.
-- 2. Products join the supabase_realtime publication so the storefront can
--    refresh as soon as the admin saves. RLS still applies, so visitors only
--    receive changes to active products.

create or replace function public.list_catalog_availability()
returns table (
  product_id uuid,
  in_stock boolean,
  tracked boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    product.id,
    coalesce(bool_or(stock.quantity > 0), false),
    count(stock.id) > 0
  from public.products as product
  left join public.product_stock as stock on stock.product_id = product.id
  where product.active = true
  group by product.id;
$$;

revoke all on function public.list_catalog_availability() from public;
grant execute on function public.list_catalog_availability() to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'products'
     ) then
    alter publication supabase_realtime add table public.products;
  end if;
end;
$$;
