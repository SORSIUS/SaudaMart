begin;

-- Canonical products are provisioned by catalog operations. A seller draft is private.
create table marketplace.products (
  id uuid primary key default gen_random_uuid(),
  canonical_code text not null unique check (char_length(btrim(canonical_code)) between 1 and 80),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  pack_amount text not null check (char_length(btrim(pack_amount)) between 1 and 60),
  active boolean not null default true
);

create table marketplace.listings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references marketplace.products(id),
  seller_business_id uuid not null,
  dispatch_location_id uuid not null,
  merchant_code text not null check (char_length(btrim(merchant_code)) between 1 and 80),
  public_state text not null default 'draft' check (public_state = 'draft'),
  created_at timestamptz not null default now(),
  foreign key (seller_business_id, dispatch_location_id) references marketplace.business_locations(business_id, id),
  unique (seller_business_id, dispatch_location_id, product_id)
);

alter table marketplace.products enable row level security;
alter table marketplace.listings enable row level security;
revoke all on marketplace.products, marketplace.listings from public, anon, authenticated;

create function marketplace.require_catalog_access(p_business uuid, p_location uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not marketplace.has_location(p_business, p_location) or not exists (
    select 1 from marketplace.membership_roles
    where membership_id = marketplace.active_membership(p_business) and role in ('owner', 'catalog_manager')
  ) then
    raise exception 'Catalog location is unavailable' using errcode = '42501';
  end if;
end;
$$;

create function public.marketplace_catalog_drafts(p_business uuid, p_location uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform marketplace.require_catalog_access(p_business, p_location);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'merchant_code', l.merchant_code,
      'canonical_code', p.canonical_code, 'name', p.name, 'pack_amount', p.pack_amount)
      order by p.name, l.id)
    from marketplace.listings l join marketplace.products p on p.id = l.product_id
    where l.seller_business_id = p_business and l.dispatch_location_id = p_location
  ), '[]'::jsonb);
end;
$$;

create function public.marketplace_create_catalog_draft(
  p_business uuid, p_location uuid, p_canonical_code text, p_merchant_code text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  product uuid;
  draft uuid;
begin
  perform marketplace.require_catalog_access(p_business, p_location);
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  perform marketplace.require_catalog_access(p_business, p_location);
  if p_merchant_code is null or char_length(btrim(p_merchant_code)) not between 1 and 80 then
    raise exception 'Merchant code is invalid' using errcode = '22023';
  end if;
  select id into product from marketplace.products where canonical_code = btrim(p_canonical_code) and active;
  if product is null then
    raise exception 'Canonical product is unavailable' using errcode = '22023';
  end if;
  insert into marketplace.listings(product_id, seller_business_id, dispatch_location_id, merchant_code)
    values (product, p_business, p_location, btrim(p_merchant_code))
    on conflict (seller_business_id, dispatch_location_id, product_id) do nothing returning id into draft;
  if draft is not null then
    perform marketplace.record_event(p_business, 'catalog.draft_created', draft);
    return draft;
  end if;
  select id into draft from marketplace.listings
    where seller_business_id = p_business and dispatch_location_id = p_location
      and product_id = product and merchant_code = btrim(p_merchant_code);
  if draft is null then
    raise exception 'Existing draft uses a different merchant code' using errcode = '23505';
  end if;
  return draft;
end;
$$;

revoke all on function marketplace.require_catalog_access(uuid, uuid),
  public.marketplace_catalog_drafts(uuid, uuid), public.marketplace_create_catalog_draft(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.marketplace_catalog_drafts(uuid, uuid),
  public.marketplace_create_catalog_draft(uuid, uuid, text, text) to authenticated;
commit;
