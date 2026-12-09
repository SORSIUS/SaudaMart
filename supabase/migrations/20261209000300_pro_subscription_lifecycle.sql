begin;

alter table marketplace.research_subscriptions
  add column starts_at timestamptz,
  add column source text not null default 'operator' check (source in ('operator', 'promotion')),
  add column cancellation_requested_at timestamptz,
  add constraint research_subscription_dates check (starts_at is null or pro_until > starts_at);

create table marketplace.research_promotions (
  id text primary key,
  code_digest bytea not null unique check (octet_length(code_digest) = 32),
  duration_days integer not null check (duration_days between 1 and 365),
  enabled boolean not null default true,
  expires_at timestamptz
);

-- This is a public launch campaign, not a credential or provider secret.
insert into marketplace.research_promotions(id, code_digest, duration_days)
values ('launch-pro', sha256(convert_to('suleiman', 'UTF8')), 30);

create table marketplace.research_promo_redemptions (
  promotion_id text not null references marketplace.research_promotions(id),
  business_id uuid not null references marketplace.businesses(id),
  actor_id uuid not null references marketplace.profiles(user_id),
  redeemed_at timestamptz not null default now(),
  primary key (promotion_id, business_id),
  unique (promotion_id, actor_id)
);

create table marketplace.research_promo_attempts (
  actor_id uuid primary key references marketplace.profiles(user_id),
  window_started timestamptz not null,
  attempts integer not null check (attempts between 1 and 10)
);

create table marketplace.research_subscription_events (
  id bigint generated always as identity primary key,
  business_id uuid not null references marketplace.businesses(id),
  actor_id uuid references marketplace.profiles(user_id),
  kind text not null check (kind in ('existing_grant','activated','extended','cancellation_requested')),
  source text not null check (source in ('operator', 'promotion')),
  recorded_at timestamptz not null default now(),
  starts_at timestamptz,
  ends_at timestamptz not null
);
create index research_subscription_history on marketplace.research_subscription_events (business_id, id desc);

insert into marketplace.research_subscription_events(business_id, kind, source, ends_at)
select business_id, 'existing_grant', source, pro_until from marketplace.research_subscriptions;

alter table marketplace.research_promotions enable row level security;
alter table marketplace.research_promo_redemptions enable row level security;
alter table marketplace.research_promo_attempts enable row level security;
alter table marketplace.research_subscription_events enable row level security;
revoke all on marketplace.research_promotions, marketplace.research_promo_redemptions,
  marketplace.research_promo_attempts, marketplace.research_subscription_events from public, anon, authenticated;

create function marketplace.research_subscription_snapshot(p_business uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', case when s.pro_until > now() then 'active' when s.pro_until is not null then 'expired' else 'free' end,
    'source', s.source,
    'starts_at', s.starts_at,
    'ends_at', s.pro_until,
    'remaining_days', greatest(0, ceil(extract(epoch from (s.pro_until - now())) / 86400))::integer,
    'renewal', case when s.cancellation_requested_at is not null and s.pro_until > now()
      then 'cancelled' else 'none' end,
    'history', coalesce((select jsonb_agg(to_jsonb(e) order by e.id desc) from (
      select id, kind, source, recorded_at, starts_at, ends_at
      from marketplace.research_subscription_events where business_id = p_business order by id desc limit 20
    ) e), '[]'::jsonb)
  ) from (select 1) current_plan left join marketplace.research_subscriptions s on s.business_id = p_business
$$;

create function marketplace.research_active_sheets(p_business uuid)
returns table (id uuid) language sql stable security definer set search_path = '' as $$
  select sheet.id from marketplace.supplier_sheets sheet where sheet.business_id = p_business
  order by sheet.indexed_at desc, sheet.id desc
  limit (marketplace.research_plan(p_business)->>'sheet_limit')::integer
$$;

-- Keep the established workspace response and its authorization checks intact.
alter function public.marketplace_research_workspace(uuid) set schema marketplace;
revoke all on function marketplace.marketplace_research_workspace(uuid) from public, anon, authenticated;

create function public.marketplace_research_workspace(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace jsonb := marketplace.marketplace_research_workspace(p_business);
  searchable_ids uuid[];
  sheets jsonb;
begin
  select array_agg(id) into searchable_ids from marketplace.research_active_sheets(p_business);
  select coalesce(jsonb_agg(item || jsonb_build_object('searchable',
    coalesce((item->>'id')::uuid = any(searchable_ids), false)) order by position), '[]'::jsonb)
  into sheets from jsonb_array_elements(workspace->'sheets') with ordinality as entries(item, position);
  return workspace || jsonb_build_object('subscription', marketplace.research_subscription_snapshot(p_business),
    'sheets', sheets);
end;
$$;

create function public.marketplace_research_redeem(p_business uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  slot integer;
  campaign marketplace.research_promotions%rowtype;
  ends timestamptz;
begin
  perform marketplace.require_owner(p_business);
  actor := auth.uid();

  -- Return ordinary outcomes rather than raising so invalid attempts still count.
  insert into marketplace.research_promo_attempts as a(actor_id, window_started, attempts)
    values(actor, now(), 1)
  on conflict (actor_id) do update set
    window_started = case when a.window_started <= now() - interval '15 minutes' then now() else a.window_started end,
    attempts = case when a.window_started <= now() - interval '15 minutes' then 1 else a.attempts + 1 end
  where a.attempts < 10 or a.window_started <= now() - interval '15 minutes'
  returning attempts into slot;
  if slot is null then return jsonb_build_object('outcome', 'rate_limited'); end if;

  if p_code is null or char_length(p_code) > 64 then
    return jsonb_build_object('outcome', 'invalid');
  end if;
  select * into campaign from marketplace.research_promotions
    where code_digest = sha256(convert_to(lower(btrim(p_code)), 'UTF8'))
      and enabled and (expires_at is null or expires_at > now())
    for share;
  if not found then return jsonb_build_object('outcome', 'invalid'); end if;

  if exists (select 1 from marketplace.research_promo_redemptions where promotion_id = campaign.id
    and (business_id = p_business or actor_id = actor)) then
    return jsonb_build_object('outcome', 'already_redeemed');
  end if;
  if exists (select 1 from marketplace.research_subscriptions where business_id = p_business and pro_until > now()) then
    return jsonb_build_object('outcome', 'already_pro');
  end if;
  insert into marketplace.research_promo_redemptions(promotion_id, business_id, actor_id)
    values(campaign.id, p_business, actor) on conflict do nothing;
  if not found then return jsonb_build_object('outcome', 'already_redeemed'); end if;

  ends := now() + make_interval(hours => campaign.duration_days * 24);
  insert into marketplace.research_subscriptions(business_id, starts_at, pro_until, source)
    values(p_business, now(), ends, 'promotion')
  on conflict (business_id) do update set starts_at = excluded.starts_at, pro_until = excluded.pro_until,
    source = excluded.source, cancellation_requested_at = null;
  insert into marketplace.research_subscription_events(business_id, actor_id, kind, source, starts_at, ends_at)
    values(p_business, actor, 'activated', 'promotion', now(), ends);
  return jsonb_build_object('outcome', 'activated', 'subscription', marketplace.research_subscription_snapshot(p_business));
end;
$$;

create function marketplace.cancel_research_renewal(p_business uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare period marketplace.research_subscriptions%rowtype;
begin
  update marketplace.research_subscriptions set cancellation_requested_at = now()
    where business_id = p_business and pro_until > now() and cancellation_requested_at is null
    returning * into period;
  if found then
    insert into marketplace.research_subscription_events(business_id, actor_id, kind, source, starts_at, ends_at)
      values(p_business, auth.uid(), 'cancellation_requested', period.source, period.starts_at, period.pro_until);
  end if;
end;
$$;

create function public.marketplace_research_cancel_renewal(p_business uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  perform marketplace.cancel_research_renewal(p_business);
  return marketplace.research_subscription_snapshot(p_business);
end;
$$;

create or replace function public.marketplace_research_set_plan(p_business uuid, p_pro_days integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_period marketplace.research_subscriptions%rowtype;
  requested_end timestamptz;
begin
  perform marketplace.require_research_operator();
  if p_pro_days is null or p_pro_days not between 0 and 365 then
    raise exception 'Invalid plan duration' using errcode = '22023';
  end if;
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  if not found then raise exception 'Business is unavailable' using errcode = '42501'; end if;
  if p_pro_days = 0 then
    perform marketplace.cancel_research_renewal(p_business);
    return;
  end if;
  requested_end := now() + make_interval(hours => p_pro_days * 24);
  select * into current_period from marketplace.research_subscriptions where business_id = p_business;
  if current_period.pro_until > now() then
    if current_period.pro_until >= requested_end then return; end if;
    update marketplace.research_subscriptions set pro_until = requested_end where business_id = p_business;
    insert into marketplace.research_subscription_events(business_id, actor_id, kind, source, starts_at, ends_at)
      values(p_business, auth.uid(), 'extended', current_period.source, current_period.starts_at, requested_end);
  else
    insert into marketplace.research_subscriptions(business_id, starts_at, pro_until, source)
      values(p_business, now(), requested_end, 'operator')
    on conflict (business_id) do update set starts_at = excluded.starts_at, pro_until = excluded.pro_until,
      source = excluded.source, cancellation_requested_at = null;
    insert into marketplace.research_subscription_events(business_id, actor_id, kind, source, starts_at, ends_at)
      values(p_business, auth.uid(), 'activated', 'operator', now(), requested_end);
  end if;
end;
$$;

create function public.marketplace_research_reserve_for_goal(p_business uuid, p_objective text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_research(p_business, array['owner','purchaser']::marketplace.staff_role[]);
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  if p_objective is null or p_objective not in ('lowest_total','lowest_unit_cost') then
    raise exception 'Invalid comparison objective' using errcode = '22023';
  end if;
  if p_objective = 'lowest_unit_cost' and marketplace.research_plan(p_business)->>'plan' <> 'pro' then
    raise sqlstate 'PT403' using message = 'Pro is required for unit-cost comparisons';
  end if;
  return public.marketplace_research_reserve(p_business, 'run');
end;
$$;

create or replace function public.marketplace_research_find(p_business uuid, p_run uuid, p_vector text, p_code text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor_id uuid := marketplace.require_research(p_business, array['owner','purchaser']::marketplace.staff_role[]);
  query_vector extensions.vector(384) := p_vector::extensions.vector(384);
begin
  if not exists (select 1 from marketplace.research_runs where id = p_run and business_id = p_business
    and actor = actor_id and status = 'running' and created_at > now() - interval '10 minutes') then
    raise exception 'Research run is unavailable' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(result order by distance, sheet_id, code) from (
    select o.facts || jsonb_build_object('sheet',s.name,'sheet_id',s.id,'revision',s.revision) as result,
      o.embedding operator(extensions.<=>) query_vector as distance, s.id as sheet_id, o.product_code as code
    from marketplace.research_active_sheets(p_business) active
    join marketplace.supplier_sheets s on s.id = active.id
    join marketplace.supplier_offers o on o.sheet_id = s.id
    where p_code is null or o.product_code = p_code
    order by distance, s.id, o.product_code limit case when p_code is null then 6 else 20 end
  ) results where p_code is not null or distance <= 0.45), '[]'::jsonb);
end;
$$;

revoke all on function marketplace.research_active_sheets(uuid), marketplace.research_subscription_snapshot(uuid), marketplace.cancel_research_renewal(uuid),
  public.marketplace_research_workspace(uuid), public.marketplace_research_redeem(uuid,text),
  public.marketplace_research_cancel_renewal(uuid), public.marketplace_research_reserve_for_goal(uuid,text)
  from public, anon, authenticated;
grant execute on function public.marketplace_research_workspace(uuid), public.marketplace_research_redeem(uuid,text),
  public.marketplace_research_cancel_renewal(uuid), public.marketplace_research_reserve_for_goal(uuid,text) to authenticated;
commit;
