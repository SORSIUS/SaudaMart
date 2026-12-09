begin;

create or replace function marketplace.research_subscription_snapshot(p_business uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', case when s.pro_until > now() then 'active' when s.pro_until is not null then 'expired' else 'free' end,
    'source', s.source,
    'starts_at', s.starts_at,
    'ends_at', s.pro_until,
    'as_of', now(),
    'remaining_days', greatest(0, ceil(extract(epoch from (s.pro_until - now())) / 86400))::integer,
    'renewal', case when s.cancellation_requested_at is not null and s.pro_until > now()
      then 'cancelled' else 'none' end,
    'history', coalesce((select jsonb_agg(to_jsonb(e) order by e.id desc) from (
      select id, kind, source, recorded_at, starts_at, ends_at
      from marketplace.research_subscription_events where business_id = p_business order by id desc limit 20
    ) e), '[]'::jsonb)
  ) from (select 1) current_plan left join marketplace.research_subscriptions s on s.business_id = p_business
$$;

create or replace function public.marketplace_research_admin(p_search text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_research_operator();
  if p_search is null or char_length(p_search) > 100 then
    raise exception 'Invalid workspace filter' using errcode = '22023';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(records) order by public_name, id) from (
    select b.id, b.public_name, case when s.pro_until > now() then 'pro' else 'free' end as plan,
      case when s.pro_until > now() then s.pro_until end as pro_until,
      case when s.pro_until > now() and s.cancellation_requested_at is not null then 'cancelled' else 'none' end as renewal,
      coalesce(u.runs, 0) as runs_used, coalesce(u.imports, 0) as imports_used
    from marketplace.businesses b left join marketplace.research_subscriptions s on s.business_id = b.id
    left join marketplace.research_usage u on u.business_id = b.id and u.month = date_trunc('month', timezone('utc', now()))::date
    where b.status = 'active' and (strpos(lower(b.public_name), lower(btrim(p_search))) > 0 or b.id::text = btrim(p_search))
    order by b.public_name, b.id limit 50
  ) records), '[]'::jsonb);
end;
$$;

commit;
