begin;

create function marketplace.require_research_operator()
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := marketplace.require_profile();
begin
  if not exists (select 1 from marketplace.platform_roles where user_id = actor and role = 'ops' and active) then
    raise exception 'Research administration is unavailable' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.marketplace_me() returns jsonb
language sql security definer set search_path = '' as $$
  select marketplace.marketplace_me() || jsonb_build_object(
    'can_review', exists (select 1 from marketplace.platform_roles where user_id = auth.uid() and role = 'reviewer' and active),
    'can_manage_plans', exists (select 1 from marketplace.platform_roles where user_id = auth.uid() and role = 'ops' and active)
  )
$$;

create function public.marketplace_research_admin(p_search text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_research_operator();
  if p_search is null or char_length(p_search) > 100 then
    raise exception 'Invalid workspace filter' using errcode = '22023';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(records) order by public_name, id) from (
    select b.id, b.public_name, case when s.pro_until > now() then 'pro' else 'free' end as plan,
      case when s.pro_until > now() then s.pro_until end as pro_until,
      coalesce(u.runs, 0) as runs_used, coalesce(u.imports, 0) as imports_used
    from marketplace.businesses b left join marketplace.research_subscriptions s on s.business_id = b.id
    left join marketplace.research_usage u on u.business_id = b.id and u.month = date_trunc('month', timezone('utc', now()))::date
    where b.status = 'active' and (strpos(lower(b.public_name), lower(btrim(p_search))) > 0 or b.id::text = btrim(p_search))
    order by b.public_name, b.id limit 50
  ) records), '[]'::jsonb);
end;
$$;

create function public.marketplace_research_set_plan(p_business uuid, p_pro_days integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_research_operator();
  if p_pro_days is null or p_pro_days not between 0 and 365 then
    raise exception 'Invalid plan duration' using errcode = '22023';
  end if;
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  if not found then raise exception 'Business is unavailable' using errcode = '42501'; end if;
  if p_pro_days = 0 then
    delete from marketplace.research_subscriptions where business_id = p_business;
  else
    insert into marketplace.research_subscriptions(business_id,pro_until)
      values(p_business,now() + make_interval(days => p_pro_days))
      on conflict (business_id) do update set pro_until = excluded.pro_until;
  end if;
  perform marketplace.record_event(p_business, case when p_pro_days = 0 then 'research.plan_free' else 'research.plan_pro' end, p_business);
end;
$$;

revoke all on function marketplace.require_research_operator(), public.marketplace_research_admin(text),
  public.marketplace_research_set_plan(uuid,integer) from public, anon, authenticated;
grant execute on function public.marketplace_research_admin(text), public.marketplace_research_set_plan(uuid,integer) to authenticated;
commit;
