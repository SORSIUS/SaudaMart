begin;

alter function public.marketplace_research_import(uuid, uuid, text, jsonb, text[]) set schema marketplace;
alter function marketplace.marketplace_research_import(uuid, uuid, text, jsonb, text[]) rename to research_import_locked;
revoke all on function marketplace.research_import_locked(uuid, uuid, text, jsonb, text[]) from authenticated;

-- Serialize final writes with the workspace plan and approval updates.
create function public.marketplace_research_import(p_business uuid, p_reservation uuid, p_name text, p_offers jsonb, p_embeddings text[])
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  return marketplace.research_import_locked(p_business, p_reservation, p_name, p_offers, p_embeddings);
end;
$$;

revoke all on function public.marketplace_research_import(uuid, uuid, text, jsonb, text[]) from public, anon;
grant execute on function public.marketplace_research_import(uuid, uuid, text, jsonb, text[]) to authenticated;

create or replace function public.marketplace_research_delete(p_business uuid, p_sheet uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  perform marketplace.require_owner(p_business);
  delete from marketplace.supplier_sheets where id = p_sheet and business_id = p_business;
  if not found then raise sqlstate 'PT404' using message = 'Supplier sheet is unavailable'; end if;
end;
$$;

commit;
