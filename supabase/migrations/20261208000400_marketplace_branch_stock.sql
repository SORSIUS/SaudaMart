begin;

-- Physical stock is recorded in saleable packs, independent of offer carton sizes.
create table marketplace.stock_balances (
  listing_id uuid primary key references marketplace.listings(id),
  available_packs integer not null check (available_packs between 0 and 1000000000)
);

create table marketplace.stock_movements (
  sequence bigint generated always as identity primary key,
  listing_id uuid not null references marketplace.listings(id),
  operation_id uuid not null,
  actor_id uuid not null references marketplace.profiles(user_id),
  delta_packs integer not null check (delta_packs between -1000000000 and 1000000000 and delta_packs <> 0),
  balance_after integer not null check (balance_after between 0 and 1000000000),
  reason text not null check (char_length(btrim(reason)) between 1 and 200),
  recorded_at timestamptz not null default now(),
  unique (listing_id, operation_id)
);
create index marketplace_stock_recent on marketplace.stock_movements (listing_id, sequence desc);

alter table marketplace.stock_balances enable row level security;
alter table marketplace.stock_movements enable row level security;
revoke all on marketplace.stock_balances, marketplace.stock_movements from public, anon, authenticated;

create function marketplace.require_stock_access(p_business uuid, p_location uuid, p_write boolean)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not marketplace.has_location(p_business, p_location) or not exists (
    select 1 from marketplace.membership_roles
    where membership_id = marketplace.active_membership(p_business)
      and (role in ('owner', 'stock_clerk') or (not p_write and role = 'catalog_manager'))
  ) then
    raise exception 'Stock location is unavailable' using errcode = '42501';
  end if;
end;
$$;

create function public.marketplace_branch_stock(p_business uuid, p_location uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform marketplace.require_stock_access(p_business, p_location, false);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'name', p.name, 'pack_amount', p.pack_amount,
      'merchant_code', l.merchant_code, 'available_packs', s.available_packs) order by p.name, l.id)
    from marketplace.listings l join marketplace.products p on p.id = l.product_id
    left join marketplace.stock_balances s on s.listing_id = l.id
    where l.seller_business_id = p_business and l.dispatch_location_id = p_location
  ), '[]'::jsonb);
end;
$$;

create function public.marketplace_stock_history(p_business uuid, p_location uuid, p_listing uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform marketplace.require_stock_access(p_business, p_location, false);
  if not exists (
    select 1 from marketplace.listings where id = p_listing and seller_business_id = p_business
      and dispatch_location_id = p_location
  ) then
    raise exception 'Stock item is unavailable' using errcode = '42501';
  end if;
  return jsonb_build_object('available_packs',
    (select available_packs from marketplace.stock_balances where listing_id = p_listing),
    'movements', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.operation_id, 'delta_packs', m.delta_packs,
        'balance_after', m.balance_after, 'reason', m.reason, 'recorded_at', m.recorded_at)
        order by m.sequence desc)
      from (
        select * from marketplace.stock_movements where listing_id = p_listing
        order by sequence desc limit 10
      ) m
    ), '[]'::jsonb));
end;
$$;

create function public.marketplace_adjust_branch_stock(
  p_business uuid, p_location uuid, p_listing uuid, p_operation uuid, p_delta_packs integer, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  existing marketplace.stock_movements%rowtype;
  amount integer;
begin
  perform marketplace.require_stock_access(p_business, p_location, true);
  -- Follow the workspace/member lock order used for location grants and revocations.
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  perform marketplace.require_stock_access(p_business, p_location, true);
  if not exists (
    select 1 from marketplace.listings where id = p_listing and seller_business_id = p_business
      and dispatch_location_id = p_location
  ) then
    raise exception 'Stock item is unavailable' using errcode = '42501';
  end if;
  if p_operation is null or p_delta_packs is null or p_delta_packs = 0
     or p_delta_packs not between -1000000000 and 1000000000
     or p_reason is null or char_length(btrim(p_reason)) not between 1 and 200 then
    raise exception 'Stock adjustment is invalid' using errcode = '22023';
  end if;
  select * into existing from marketplace.stock_movements
    where listing_id = p_listing and operation_id = p_operation;
  if found then
    if existing.actor_id <> auth.uid() or existing.delta_packs <> p_delta_packs or existing.reason <> btrim(p_reason) then
      raise exception 'Stock adjustment key was already used' using errcode = '23505';
    end if;
    return public.marketplace_stock_history(p_business, p_location, p_listing);
  end if;
  amount := coalesce((select available_packs from marketplace.stock_balances where listing_id = p_listing), 0)
    + p_delta_packs;
  if amount not between 0 and 1000000000 then
    raise sqlstate 'PT409' using message = 'Stock adjustment exceeds the balance limits';
  end if;
  insert into marketplace.stock_balances(listing_id, available_packs) values (p_listing, amount)
    on conflict (listing_id) do update set available_packs = excluded.available_packs;
  insert into marketplace.stock_movements(listing_id, operation_id, actor_id, delta_packs, balance_after, reason)
    values (p_listing, p_operation, auth.uid(), p_delta_packs, amount, btrim(p_reason));
  return public.marketplace_stock_history(p_business, p_location, p_listing);
end;
$$;

create function public.marketplace_stock_estimate_context(p_business uuid, p_location uuid, p_listing uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'terms', public.marketplace_offer_terms(p_business, p_location, p_listing),
    'available_packs', (select available_packs from marketplace.stock_balances where listing_id = p_listing)
  )
$$;

revoke all on function marketplace.require_stock_access(uuid, uuid, boolean),
  public.marketplace_branch_stock(uuid, uuid), public.marketplace_stock_history(uuid, uuid, uuid),
  public.marketplace_adjust_branch_stock(uuid, uuid, uuid, uuid, integer, text),
  public.marketplace_stock_estimate_context(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.marketplace_branch_stock(uuid, uuid), public.marketplace_stock_history(uuid, uuid, uuid),
  public.marketplace_adjust_branch_stock(uuid, uuid, uuid, uuid, integer, text),
  public.marketplace_stock_estimate_context(uuid, uuid, uuid) to authenticated;
commit;
