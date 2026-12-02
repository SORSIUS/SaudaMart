create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 100),
  code text check (code = btrim(code) and length(code) between 1 and 50),
  unit text not null check (unit = btrim(unit) and length(unit) between 1 and 24),
  unit_price numeric not null check (unit_price between 0 and 9999999999.99 and unit_price = trunc(unit_price, 2)),
  quantity integer not null check (quantity between 0 and 1000000000),
  low_stock integer not null check (low_stock between 0 and 1000000000),
  stock_revision bigint not null default 0
);

create unique index stock_items_code on public.stock_items (owner_id, lower(code)) where code is not null;
create unique index stock_items_uncoded_name on public.stock_items (owner_id, lower(name), lower(unit)) where code is null;
create index stock_items_owner on public.stock_items (owner_id, id);

alter table public.stock_items enable row level security;
revoke all on public.stock_items from public, anon, authenticated;
grant select on public.stock_items to authenticated;
grant insert (owner_id, name, code, unit, unit_price, quantity, low_stock) on public.stock_items to authenticated;
grant update (name, code, unit_price, low_stock) on public.stock_items to authenticated;

create policy stock_read on public.stock_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy stock_create on public.stock_items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy stock_edit on public.stock_items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.adjust_stock(p_item uuid, p_revision bigint, p_delta integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  item public.stock_items%rowtype;
  next_quantity bigint;
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'Enter a positive stock quantity' using errcode = '22023';
  end if;
  select * into item from public.stock_items
    where id = p_item and owner_id = auth.uid() for update;
  if not found then
    raise exception 'Stock item is unavailable' using errcode = '42501';
  end if;
  if p_revision is distinct from item.stock_revision then
    raise exception 'Stock changed. Check the current quantity before trying again.' using errcode = '40001';
  end if;
  next_quantity := item.quantity::bigint + p_delta;
  if next_quantity < 0 then
    raise exception 'There is not enough stock for this removal' using errcode = '22023';
  end if;
  if next_quantity > 1000000000 then
    raise exception 'Stock quantity cannot exceed 1,000,000,000' using errcode = '22023';
  end if;
  update public.stock_items set quantity = next_quantity, stock_revision = stock_revision + 1
    where id = p_item;
end;
$$;

revoke all on function public.adjust_stock(uuid, bigint, integer) from public, anon, authenticated;
grant execute on function public.adjust_stock(uuid, bigint, integer) to authenticated;
