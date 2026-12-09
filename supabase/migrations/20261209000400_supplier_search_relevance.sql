begin;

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
  -- BGE can put unrelated products above 0.55 similarity. Keep suggestions conservative.
  -- An explicitly confirmed product code does not use the similarity threshold.
  ) results where p_code is not null or distance <= 0.35), '[]'::jsonb);
end;
$$;

commit;
