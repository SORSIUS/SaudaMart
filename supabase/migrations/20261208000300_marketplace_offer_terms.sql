begin;

-- Published offers can later point to these immutable terms without changing past prices.
create table marketplace.offer_versions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references marketplace.listings(id),
  created_by uuid not null references marketplace.profiles(user_id),
  version_no integer not null check (version_no > 0),
  packs_per_carton integer not null check (packs_per_carton between 1 and 10000),
  created_at timestamptz not null default now(),
  unique (listing_id, version_no)
);

create table marketplace.offer_tiers (
  id uuid primary key default gen_random_uuid(),
  offer_version_id uuid not null references marketplace.offer_versions(id),
  kind text not null check (kind = 'public_bulk'),
  unit_price_minor bigint not null check (unit_price_minor between 1 and 999999999999),
  minimum_paid_cartons integer not null check (minimum_paid_cartons between 1 and 10000),
  buy_cartons integer not null check (buy_cartons between 0 and 10000),
  free_cartons integer not null check (free_cartons between 0 and 10000),
  check ((buy_cartons = 0) = (free_cartons = 0)),
  unique (offer_version_id, kind)
);

alter table marketplace.offer_versions enable row level security;
alter table marketplace.offer_tiers enable row level security;
revoke all on marketplace.offer_versions, marketplace.offer_tiers from public, anon, authenticated;

create function marketplace.require_draft_for_location(p_business uuid, p_location uuid, p_listing uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform marketplace.require_catalog_access(p_business, p_location);
  if not exists (
    select 1 from marketplace.listings
    where id = p_listing and seller_business_id = p_business and dispatch_location_id = p_location
      and public_state = 'draft'
  ) then
    raise exception 'Catalog draft is unavailable' using errcode = '42501';
  end if;
end;
$$;

create function public.marketplace_offer_terms(p_business uuid, p_location uuid, p_listing uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform marketplace.require_draft_for_location(p_business, p_location, p_listing);
  return (
    select jsonb_build_object('version_no', v.version_no, 'packs_per_carton', v.packs_per_carton,
      'carton_price_minor', t.unit_price_minor, 'minimum_paid_cartons', t.minimum_paid_cartons,
      'buy_cartons', t.buy_cartons, 'free_cartons', t.free_cartons)
    from marketplace.offer_versions v join marketplace.offer_tiers t on t.offer_version_id = v.id
    where v.listing_id = p_listing and t.kind = 'public_bulk'
    order by v.version_no desc limit 1
  );
end;
$$;

create function public.marketplace_save_offer_terms(
  p_business uuid, p_location uuid, p_listing uuid, p_expected_version integer, p_packs_per_carton integer,
  p_carton_price_minor bigint, p_minimum_paid_cartons integer, p_buy_cartons integer, p_free_cartons integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  latest jsonb;
  current_version integer;
  saved_version uuid;
begin
  perform marketplace.require_draft_for_location(p_business, p_location, p_listing);
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  latest := public.marketplace_offer_terms(p_business, p_location, p_listing);
  current_version := coalesce((latest ->> 'version_no')::integer, 0);
  if p_expected_version is null or p_expected_version < 0
     or p_packs_per_carton is null or p_packs_per_carton not between 1 and 10000
     or p_carton_price_minor is null or p_carton_price_minor not between 1 and 999999999999
     or p_minimum_paid_cartons is null or p_minimum_paid_cartons not between 1 and 10000
     or p_buy_cartons is null or p_buy_cartons not between 0 and 10000
     or p_free_cartons is null or p_free_cartons not between 0 and 10000
     or (p_buy_cartons = 0) <> (p_free_cartons = 0) then
    raise exception 'Offer terms are invalid' using errcode = '22023';
  end if;
  if latest - 'version_no' = jsonb_build_object('packs_per_carton',p_packs_per_carton,
    'carton_price_minor',p_carton_price_minor,'minimum_paid_cartons',p_minimum_paid_cartons,
    'buy_cartons',p_buy_cartons,'free_cartons',p_free_cartons) then
    return latest;
  end if;
  if p_expected_version <> current_version then
    raise exception 'Offer terms have changed' using errcode = '23505';
  end if;
  insert into marketplace.offer_versions(listing_id, created_by, version_no, packs_per_carton)
    values (p_listing, auth.uid(), current_version + 1, p_packs_per_carton) returning id into saved_version;
  insert into marketplace.offer_tiers(offer_version_id, kind, unit_price_minor, minimum_paid_cartons, buy_cartons, free_cartons)
    values (saved_version, 'public_bulk', p_carton_price_minor, p_minimum_paid_cartons, p_buy_cartons, p_free_cartons);
  perform marketplace.record_event(p_business, 'catalog.offer_version_created', saved_version);
  return public.marketplace_offer_terms(p_business, p_location, p_listing);
end;
$$;

revoke all on function marketplace.require_draft_for_location(uuid, uuid, uuid),
  public.marketplace_offer_terms(uuid, uuid, uuid),
  public.marketplace_save_offer_terms(uuid, uuid, uuid, integer, integer, bigint, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.marketplace_offer_terms(uuid, uuid, uuid),
  public.marketplace_save_offer_terms(uuid, uuid, uuid, integer, integer, bigint, integer, integer, integer)
  to authenticated;
commit;
