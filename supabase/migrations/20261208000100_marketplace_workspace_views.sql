begin;

-- Keep the existing session projection and extend it with the caller's review capability.
alter function public.marketplace_me() set schema marketplace;
revoke all on function marketplace.marketplace_me() from public, anon, authenticated;
create function public.marketplace_me() returns jsonb
language sql security definer set search_path = '' as $$
  select marketplace.marketplace_me() || jsonb_build_object('can_review', exists (
    select 1 from marketplace.platform_roles where user_id = auth.uid() and role = 'reviewer' and active
  ))
$$;

create function public.marketplace_team(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not marketplace.is_owner(p_business) then
    raise exception 'Business is unavailable' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'display_name', p.display_name,
        'roles', (select jsonb_agg(r.role order by r.role) from marketplace.membership_roles r where r.membership_id = m.id),
        'location_ids', coalesce((select jsonb_agg(g.location_id order by g.location_id)
          from marketplace.location_grants g where g.membership_id = m.id), '[]'::jsonb)
      ) order by p.display_name, m.id)
      from marketplace.memberships m join marketplace.profiles p on p.user_id = m.user_id
      where m.business_id = p_business and m.status = 'active'
    ), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.staff_role,
        'expires_at', i.expires_at) order by i.expires_at, i.id)
      from marketplace.business_invites i where i.business_id = p_business and i.used_at is null
        and i.revoked_at is null and i.expires_at > now()
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.marketplace_team(uuid), public.marketplace_me() from public, anon, authenticated;
grant execute on function public.marketplace_team(uuid), public.marketplace_me() to authenticated;
commit;
