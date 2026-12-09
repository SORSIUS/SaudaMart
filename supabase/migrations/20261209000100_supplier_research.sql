begin;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create table marketplace.research_subscriptions (
  business_id uuid primary key references marketplace.businesses(id),
  pro_until timestamptz not null
);
create table marketplace.research_usage (
  business_id uuid not null references marketplace.businesses(id),
  month date not null,
  runs integer not null default 0 check (runs >= 0),
  imports integer not null default 0 check (imports >= 0),
  primary key (business_id, month)
);
create table marketplace.research_imports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references marketplace.businesses(id),
  actor uuid not null references marketplace.profiles(user_id),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index marketplace_research_import_expiry on marketplace.research_imports (business_id, expires_at);
create table marketplace.supplier_sheets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references marketplace.businesses(id),
  name text not null check (char_length(name) between 1 and 120),
  revision integer not null default 1 check (revision > 0),
  indexed_at timestamptz not null default now(),
  unique (business_id, name)
);
create table marketplace.supplier_offers (
  sheet_id uuid not null references marketplace.supplier_sheets(id) on delete cascade,
  product_code text not null check (product_code ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$'),
  facts jsonb not null check (jsonb_typeof(facts) = 'object' and octet_length(facts::text) <= 2400),
  embedding extensions.vector(384) not null,
  primary key (sheet_id, product_code)
);
create table marketplace.research_runs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references marketplace.businesses(id),
  actor uuid not null references marketplace.profiles(user_id),
  created_at timestamptz not null default clock_timestamp(),
  status text not null default 'running' check (status in ('running','draft','no_match','failed','approved')),
  result jsonb check (result is null or (jsonb_typeof(result) = 'object' and octet_length(result::text) <= 30000)),
  reviewed_by uuid references marketplace.profiles(user_id),
  reviewed_at timestamptz
);
create index marketplace_research_recent on marketplace.research_runs (business_id, created_at desc);

alter table marketplace.research_subscriptions enable row level security;
alter table marketplace.research_usage enable row level security;
alter table marketplace.research_imports enable row level security;
alter table marketplace.supplier_sheets enable row level security;
alter table marketplace.supplier_offers enable row level security;
alter table marketplace.research_runs enable row level security;
revoke all on marketplace.research_subscriptions, marketplace.research_usage, marketplace.research_imports, marketplace.supplier_sheets,
  marketplace.supplier_offers, marketplace.research_runs from public, anon, authenticated;

create function marketplace.require_research(p_business uuid, p_roles marketplace.staff_role[])
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  member_id uuid := marketplace.active_membership(p_business);
begin
  if not exists (select 1 from marketplace.membership_roles where membership_id = member_id and role = any(p_roles)) then
    raise exception 'Research access is unavailable' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

create function marketplace.research_plan(p_business uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when exists (
    select 1 from marketplace.research_subscriptions where business_id = p_business and pro_until > now()
  ) then jsonb_build_object('plan','pro','run_limit',200,'import_limit',80,'sheet_limit',20)
    else jsonb_build_object('plan','free','run_limit',20,'import_limit',12,'sheet_limit',5) end
$$;

create function public.marketplace_research_workspace(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform marketplace.require_research(p_business, array['owner','purchaser','approver']::marketplace.staff_role[]);
  return marketplace.research_plan(p_business) || jsonb_build_object(
    'runs_used', coalesce(u.runs,0), 'imports_used', coalesce(u.imports,0),
    'pro_until', (select pro_until from marketplace.research_subscriptions where business_id = p_business and pro_until > now()),
    'sheets', coalesce((select jsonb_agg(jsonb_build_object('id', s.id,'name',s.name,'revision',s.revision,
      'offers',(select count(*) from marketplace.supplier_offers o where o.sheet_id = s.id)) order by s.name)
      from marketplace.supplier_sheets s where s.business_id = p_business), '[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from (
      select id, status, result, created_at, reviewed_at from marketplace.research_runs
      where business_id = p_business and status in ('draft','no_match','approved') order by created_at desc limit 10
    ) d), '[]'::jsonb)
  ) from (select 1) x left join marketplace.research_usage u on u.business_id = p_business
    and u.month = date_trunc('month', timezone('utc', now()))::date;
end;
$$;

create function public.marketplace_research_reserve(p_business uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid;
  period date := date_trunc('month', timezone('utc', now()))::date;
  limits jsonb;
  reserved uuid;
begin
  if p_kind is null or p_kind not in ('run','import') then
    raise exception 'Unknown research operation' using errcode = '22023';
  end if;
  if p_kind = 'import' then
    perform marketplace.require_owner(p_business);
    actor_id := auth.uid();
  else
    perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
    actor_id := marketplace.require_research(p_business, array['owner','purchaser']::marketplace.staff_role[]);
  end if;
  limits := marketplace.research_plan(p_business);
  insert into marketplace.research_usage (business_id,month) values(p_business,period) on conflict do nothing;
  update marketplace.research_usage
    set runs = runs + (p_kind = 'run')::integer, imports = imports + (p_kind = 'import')::integer
    where business_id = p_business and month = period and
      case when p_kind = 'run' then runs < (limits->>'run_limit')::integer
        else imports < (limits->>'import_limit')::integer end;
  if not found then raise sqlstate 'PT429' using message = 'Monthly research allowance reached'; end if;
  if p_kind = 'run' then
    insert into marketplace.research_runs (business_id,actor) values(p_business,actor_id) returning id into reserved;
  else
    delete from marketplace.research_imports where business_id = p_business and expires_at <= now();
    insert into marketplace.research_imports (business_id,actor) values(p_business,actor_id) returning id into reserved;
  end if;
  return reserved;
end;
$$;

create function public.marketplace_research_import(p_business uuid, p_reservation uuid, p_name text, p_offers jsonb, p_embeddings text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sheet uuid;
  offer jsonb;
  offset_index integer := 1;
begin
  perform marketplace.require_owner(p_business);
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120
    or p_offers is null or jsonb_typeof(p_offers) <> 'array' or jsonb_array_length(p_offers) not between 1 and 100
    or cardinality(p_embeddings) is distinct from jsonb_array_length(p_offers) then
    raise exception 'Invalid supplier sheet' using errcode = '22023';
  end if;
  delete from marketplace.research_imports where id = p_reservation and business_id = p_business
    and actor = auth.uid() and expires_at > now();
  if not found then raise sqlstate 'PT409' using message = 'Import reservation is unavailable'; end if;
  select id into sheet from marketplace.supplier_sheets where business_id = p_business and name = btrim(p_name);
  if sheet is null then
    if (select count(*) from marketplace.supplier_sheets where business_id = p_business)
      >= (marketplace.research_plan(p_business)->>'sheet_limit')::integer then
      raise sqlstate 'PT409' using message = 'Sheet limit reached';
    end if;
    insert into marketplace.supplier_sheets(business_id,name) values(p_business,btrim(p_name)) returning id into sheet;
  else
    update marketplace.supplier_sheets set revision = revision + 1, indexed_at = now() where id = sheet;
    delete from marketplace.supplier_offers where sheet_id = sheet;
  end if;
  for offer in select value from jsonb_array_elements(p_offers) loop
    insert into marketplace.supplier_offers(sheet_id,product_code,facts,embedding)
      values(sheet,offer->>'product_code',offer,p_embeddings[offset_index]::extensions.vector(384));
    offset_index := offset_index + 1;
  end loop;
  return sheet;
end;
$$;

create function public.marketplace_research_delete(p_business uuid, p_sheet uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  delete from marketplace.supplier_sheets where id = p_sheet and business_id = p_business;
end;
$$;

create function public.marketplace_research_find(p_business uuid, p_run uuid, p_vector text, p_code text default null)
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
    from marketplace.supplier_sheets s join marketplace.supplier_offers o on o.sheet_id = s.id
    where s.business_id = p_business and (p_code is null or o.product_code = p_code)
    order by distance, s.id, o.product_code limit case when p_code is null then 6 else 20 end
  ) results where p_code is not null or distance <= 0.45), '[]'::jsonb);
end;
$$;

create function public.marketplace_research_finish(p_business uuid, p_run uuid, p_status text, p_result jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := marketplace.require_research(p_business, array['owner','purchaser']::marketplace.staff_role[]);
begin
  if p_status is null or p_status not in ('draft','no_match','failed')
     or (p_status = 'failed') <> (p_result is null) then
    raise exception 'Invalid research outcome' using errcode = '22023';
  end if;
  update marketplace.research_runs set status = p_status, result = p_result
    where id = p_run and business_id = p_business and actor = actor_id and status = 'running';
  if not found then raise sqlstate 'PT409' using message = 'Research run already finished'; end if;
end;
$$;

create function public.marketplace_research_approve(p_business uuid, p_run uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  reviewer uuid;
begin
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  reviewer := marketplace.require_research(p_business, array['owner','approver']::marketplace.staff_role[]);
  update marketplace.research_runs r set status = 'approved', reviewed_by = reviewer, reviewed_at = now()
    where id = p_run and business_id = p_business and status = 'draft'
    and jsonb_typeof(r.result->'data'->'offers') = 'array' and jsonb_array_length(r.result->'data'->'offers') > 0
    and not exists (
      select 1 from jsonb_array_elements(r.result->'data'->'offers') f
      where not exists (select 1 from marketplace.supplier_sheets s where s.business_id = p_business
        and s.id::text = f->>'sheet_id' and s.revision::text = f->>'revision')
    );
  if not found then raise sqlstate 'PT409' using message = 'Draft unavailable or source changed'; end if;
end;
$$;

revoke all on function marketplace.require_research(uuid, marketplace.staff_role[]), marketplace.research_plan(uuid),
  public.marketplace_research_workspace(uuid), public.marketplace_research_reserve(uuid,text),
  public.marketplace_research_import(uuid,uuid,text,jsonb,text[]), public.marketplace_research_delete(uuid,uuid),
  public.marketplace_research_find(uuid,uuid,text,text), public.marketplace_research_finish(uuid,uuid,text,jsonb),
  public.marketplace_research_approve(uuid,uuid) from public, anon, authenticated;
grant execute on function public.marketplace_research_workspace(uuid), public.marketplace_research_reserve(uuid,text),
  public.marketplace_research_import(uuid,uuid,text,jsonb,text[]), public.marketplace_research_delete(uuid,uuid),
  public.marketplace_research_find(uuid,uuid,text,text), public.marketplace_research_finish(uuid,uuid,text,jsonb),
  public.marketplace_research_approve(uuid,uuid) to authenticated;
commit;
