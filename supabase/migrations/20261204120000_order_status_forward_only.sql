-- Order status moves forward only, one step at a time, and never back:
--
--   pending -> confirmed -> shipped -> delivered
--   pending / confirmed / shipped -> cancelled
--
-- delivered and cancelled are final. The rule lives in the database, so it
-- holds for the admin panel and any other client. No data is changed.

create or replace function public.enforce_order_status_flow()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if (old.status = 'pending' and new.status in ('confirmed', 'cancelled'))
     or (old.status = 'confirmed' and new.status in ('shipped', 'cancelled'))
     or (old.status = 'shipped' and new.status in ('delivered', 'cancelled')) then
    return new;
  end if;

  raise exception 'order_status_backward'
    using detail = format('Cannot change order status from %s to %s.', old.status, new.status);
end;
$$;

drop trigger if exists orders_enforce_status_flow on public.orders;
create trigger orders_enforce_status_flow
before update of status on public.orders
for each row execute function public.enforce_order_status_flow();

comment on function public.enforce_order_status_flow() is
  'Order status only moves forward: pending > confirmed > shipped > delivered, or to cancelled before delivery.';
