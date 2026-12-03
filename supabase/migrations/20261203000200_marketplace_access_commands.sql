begin;

create function marketplace.require_profile()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  name text;
begin
  select left(nullif(btrim(raw_user_meta_data ->> 'display_name'), ''), 100) into name
    from auth.users
   where id = actor and email_confirmed_at is not null and nullif(btrim(email), '') is not null;
  if not found then
    raise exception 'A verified account is required' using errcode = '42501';
  end if;
  insert into marketplace.profiles(user_id, display_name)
    values (actor, coalesce(name, 'SaudaMart member')) on conflict (user_id) do nothing;
  if not exists (select 1 from marketplace.profiles where user_id = actor and account_status = 'active') then
    raise exception 'Account is unavailable' using errcode = '42501';
  end if;
  return actor;
end;
$$;

create function marketplace.require_owner(p_business uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not marketplace.is_owner(p_business) then
    raise exception 'Business is unavailable' using errcode = '42501';
  end if;
  -- Mutations lock the workspace before membership and invitation rows.
  perform 1 from marketplace.businesses where id = p_business and status = 'active' for update;
  if not found or not marketplace.is_owner(p_business) then
    raise exception 'Business is unavailable' using errcode = '42501';
  end if;
  return marketplace.active_membership(p_business);
end;
$$;

create function marketplace.record_event(p_business uuid, p_action text, p_target uuid)
returns void language sql security definer set search_path = '' as $$
  insert into marketplace.audit_events(actor_user_id, business_id, action, target_id)
  values (auth.uid(), p_business, p_action, p_target)
$$;

create function public.marketplace_me()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := marketplace.require_profile();
begin
  return jsonb_build_object(
    'user_id', actor,
    'display_name', (select display_name from marketplace.profiles where user_id = actor),
    'businesses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'public_name', b.public_name, 'membership_id', m.id,
        'roles', (select coalesce(jsonb_agg(mr.role order by mr.role), '[]'::jsonb)
                    from marketplace.membership_roles mr where mr.membership_id = m.id),
        'locations', (select coalesce(jsonb_agg(
                        jsonb_build_object('id', l.id, 'label', l.label, 'dispatch_area', l.dispatch_area)
                        order by l.label), '[]'::jsonb)
                        from marketplace.business_locations l
                       where l.business_id = b.id and marketplace.has_location(b.id, l.id)),
        'capabilities', (select coalesce(jsonb_object_agg(capability, status), '{}'::jsonb)
                           from (
                             select distinct on (v.capability) v.capability, v.status
                               from marketplace.verification_cases v
                              where v.business_id = b.id
                              order by v.capability, (v.status = 'pending') desc, v.decided_at desc nulls last, v.id desc
                           ) latest)
      ) order by b.public_name, b.id)
      from marketplace.memberships m join marketplace.businesses b on b.id = m.business_id
      where m.user_id = actor and m.id = marketplace.active_membership(b.id)
    ), '[]'::jsonb)
  );
end;
$$;

create function public.marketplace_create_business(p_creation_key uuid, p_legal_name text, p_public_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := marketplace.require_profile();
  business uuid;
  member_id uuid;
begin
  if p_creation_key is null or p_legal_name is null or p_public_name is null
     or char_length(btrim(p_legal_name)) not between 1 and 150
     or char_length(btrim(p_public_name)) not between 1 and 100 then
    raise exception 'Business details are invalid' using errcode = '22023';
  end if;

  insert into marketplace.businesses(created_by, creation_key, legal_name, public_name)
  values (actor, p_creation_key, btrim(p_legal_name), btrim(p_public_name))
  on conflict (created_by, creation_key) do nothing returning id into business;
  if business is null then
    select id into business from marketplace.businesses
     where created_by = actor and creation_key = p_creation_key
       and legal_name = btrim(p_legal_name) and public_name = btrim(p_public_name);
    if business is null then
      raise exception 'Creation key was already used for different details' using errcode = '23505';
    end if;
    return business;
  end if;

  insert into marketplace.memberships(business_id, user_id, location_scope)
  values (business, actor, 'all') returning id into member_id;
  insert into marketplace.membership_roles values (member_id, 'owner');
  perform marketplace.record_event(business, 'business.created', business);
  return business;
end;
$$;

create function public.marketplace_create_location(p_business uuid, p_label text, p_dispatch_area text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  location uuid;
begin
  perform marketplace.require_owner(p_business);
  if p_label is null or p_dispatch_area is null or char_length(btrim(p_label)) not between 1 and 100
     or char_length(btrim(p_dispatch_area)) not between 1 and 120 then
    raise exception 'Location details are invalid' using errcode = '22023';
  end if;
  insert into marketplace.business_locations(business_id, label, dispatch_area)
  values (p_business, btrim(p_label), btrim(p_dispatch_area))
  on conflict (business_id, lower(label)) do nothing returning id into location;
  if location is null then
    select id into location from marketplace.business_locations
     where business_id = p_business and lower(label) = lower(btrim(p_label))
       and dispatch_area = btrim(p_dispatch_area) and active;
    if location is null then
      raise exception 'Location label is already in use' using errcode = '23505';
    end if;
    return location;
  end if;
  perform marketplace.record_event(p_business, 'location.created', location);
  return location;
end;
$$;

create function public.marketplace_invite_staff(p_business uuid, p_email text, p_role marketplace.staff_role)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_member uuid := marketplace.require_owner(p_business);
  code uuid := gen_random_uuid();
  invite marketplace.business_invites%rowtype;
  email_address text := lower(btrim(p_email));
begin
  if p_role is null or p_role = 'owner' or email_address is null or char_length(email_address) > 254
     or email_address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Staff email or role is invalid' using errcode = '22023';
  end if;
  insert into marketplace.business_invites(business_id, invited_by, email, token_digest, staff_role)
  values (p_business, owner_member, email_address, sha256(convert_to(code::text, 'UTF8')), p_role)
  returning * into invite;
  perform marketplace.record_event(p_business, 'invitation.created', invite.id);
  return jsonb_build_object('id', invite.id, 'code', code, 'expires_at', invite.expires_at);
end;
$$;

create function public.marketplace_accept_invite(p_code uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := marketplace.require_profile();
  business uuid;
  invite marketplace.business_invites%rowtype;
  member_id uuid;
begin
  select i.business_id into business from marketplace.business_invites i
   join auth.users u on u.id = actor and lower(btrim(u.email)) = i.email
   where i.token_digest = sha256(convert_to(p_code::text, 'UTF8'));
  perform 1 from marketplace.businesses where id = business and status = 'active' for update;
  if not found then
    raise exception 'Invitation is unavailable' using errcode = '42501';
  end if;
  select i.* into invite from marketplace.business_invites i
   join auth.users u on u.id = actor and lower(btrim(u.email)) = i.email
   where i.token_digest = sha256(convert_to(p_code::text, 'UTF8'))
   for update of i;
  if not found or invite.revoked_at is not null or invite.expires_at <= now() then
    raise exception 'Invitation is unavailable' using errcode = '42501';
  end if;
  if invite.used_at is not null then
    member_id := marketplace.active_membership(invite.business_id);
    if invite.accepted_by = actor and member_id is not null then
      return member_id;
    end if;
    raise exception 'Invitation is unavailable' using errcode = '42501';
  end if;
  insert into marketplace.memberships(business_id, user_id, status, location_scope)
    values (invite.business_id, actor, 'active', 'assigned')
    on conflict (business_id, user_id) do update set status = 'active', location_scope = 'assigned'
    where marketplace.memberships.status = 'revoked'
    returning id into member_id;
  if member_id is null then
    raise exception 'An active membership already exists' using errcode = '23505';
  end if;
  insert into marketplace.membership_roles values (member_id, invite.staff_role);
  update marketplace.business_invites set used_at = now(), accepted_by = actor where id = invite.id;
  perform marketplace.record_event(invite.business_id, 'invitation.accepted', invite.id);
  return member_id;
end;
$$;

create function public.marketplace_revoke_invite(p_business uuid, p_invite uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  update marketplace.business_invites set revoked_at = now()
   where id = p_invite and business_id = p_business and used_at is null and revoked_at is null;
  if found then
    perform marketplace.record_event(p_business, 'invitation.revoked', p_invite);
  end if;
end;
$$;

create function public.marketplace_grant_location(p_business uuid, p_member uuid, p_location uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  perform 1 from marketplace.memberships
    where id = p_member and business_id = p_business and status = 'active' and location_scope = 'assigned'
    for update;
  if not found or not exists (
    select 1 from marketplace.business_locations
     where id = p_location and business_id = p_business and active
  ) then
    raise exception 'Membership or location is unavailable' using errcode = '42501';
  end if;
  insert into marketplace.location_grants values (p_business, p_member, p_location) on conflict do nothing;
  if found then
    perform marketplace.record_event(p_business, 'location.granted', p_member);
  end if;
end;
$$;

create function public.marketplace_revoke_member(p_business uuid, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform marketplace.require_owner(p_business);
  update marketplace.memberships set status = 'revoked'
   where id = p_member and business_id = p_business and status = 'active' and location_scope = 'assigned';
  if not found then
    return;
  end if;
  delete from marketplace.location_grants where membership_id = p_member;
  delete from marketplace.membership_roles where membership_id = p_member;
  -- An unused invite should not silently restore previously revoked access.
  update marketplace.business_invites i set revoked_at = now()
    from marketplace.memberships m
    join auth.users u on u.id = m.user_id
   where m.id = p_member and i.business_id = p_business and i.email = lower(btrim(u.email))
     and i.used_at is null and i.revoked_at is null;
  perform marketplace.record_event(p_business, 'membership.revoked', p_member);
end;
$$;

create function public.marketplace_submit_verification(p_business uuid, p_capability marketplace.capability)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  owner_member uuid := marketplace.require_owner(p_business);
  case_id uuid;
begin
  if p_capability is null then
    raise exception 'A capability is required' using errcode = '22023';
  end if;
  if (select status from marketplace.verification_cases
       where business_id = p_business and capability = p_capability and decided_at is not null
       order by decided_at desc, id desc limit 1) = 'approved' then
    raise exception 'Capability is already approved' using errcode = '23505';
  end if;
  insert into marketplace.verification_cases(business_id, submitted_by, capability)
  values (p_business, owner_member, p_capability)
  on conflict (business_id, capability) where status = 'pending' do nothing returning id into case_id;
  if case_id is null then
    select id into case_id from marketplace.verification_cases
     where business_id = p_business and capability = p_capability and status = 'pending';
  else
    perform marketplace.record_event(p_business, 'verification.submitted', case_id);
  end if;
  return case_id;
end;
$$;

create function public.marketplace_assigned_verifications()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := marketplace.require_profile();
begin
  if not exists (select 1 from marketplace.platform_roles
                  where user_id = actor and role = 'reviewer' and active) then
    raise exception 'Reviewer access is required' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', v.id, 'business_id', v.business_id, 'legal_name', b.legal_name,
      'public_name', b.public_name, 'capability', v.capability, 'submitted_at', v.submitted_at
    ) order by v.submitted_at, v.id)
    from marketplace.verification_cases v join marketplace.businesses b on b.id = v.business_id
    where v.assigned_to = actor and v.status = 'pending' and b.status = 'active'
      and marketplace.active_membership(b.id) is null
  ), '[]'::jsonb);
end;
$$;

create function public.marketplace_decide_verification(p_case uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := marketplace.require_profile();
  business uuid;
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') or p_reason is null
     or char_length(btrim(p_reason)) not between 1 and 1000 then
    raise exception 'Verification decision or reason is invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from marketplace.platform_roles
                  where user_id = actor and role = 'reviewer' and active) then
    raise exception 'Reviewer access is required' using errcode = '42501';
  end if;
  select v.business_id into business
    from marketplace.verification_cases v join marketplace.businesses b on b.id = v.business_id
   where v.id = p_case and v.assigned_to = actor and b.status = 'active'
   for update of b;
  if not found or marketplace.active_membership(business) is not null then
    raise exception 'Case is unavailable' using errcode = '42501';
  end if;
  update marketplace.verification_cases
     set status = p_decision, decided_at = now(), reviewed_by = actor, private_reason = btrim(p_reason)
   where id = p_case and assigned_to = actor and status = 'pending';
  if not found then
    if exists (select 1 from marketplace.verification_cases
               where id = p_case and reviewed_by = actor and status = p_decision
                 and private_reason = btrim(p_reason)) then return; end if;
    raise exception 'Case was already decided' using errcode = '23505';
  end if;
  perform marketplace.record_event(business, 'verification.' || p_decision, p_case);
end;
$$;

revoke all on function marketplace.require_profile(), marketplace.require_owner(uuid),
  marketplace.record_event(uuid, text, uuid) from public, anon, authenticated;

revoke all on function public.marketplace_me(),
  public.marketplace_create_business(uuid, text, text), public.marketplace_create_location(uuid, text, text),
  public.marketplace_invite_staff(uuid, text, marketplace.staff_role), public.marketplace_accept_invite(uuid),
  public.marketplace_revoke_invite(uuid, uuid), public.marketplace_grant_location(uuid, uuid, uuid),
  public.marketplace_revoke_member(uuid, uuid), public.marketplace_submit_verification(uuid, marketplace.capability),
  public.marketplace_assigned_verifications(), public.marketplace_decide_verification(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.marketplace_me(),
  public.marketplace_create_business(uuid, text, text), public.marketplace_create_location(uuid, text, text),
  public.marketplace_invite_staff(uuid, text, marketplace.staff_role), public.marketplace_accept_invite(uuid),
  public.marketplace_revoke_invite(uuid, uuid), public.marketplace_grant_location(uuid, uuid, uuid),
  public.marketplace_revoke_member(uuid, uuid), public.marketplace_submit_verification(uuid, marketplace.capability),
  public.marketplace_assigned_verifications(), public.marketplace_decide_verification(uuid, text, text)
  to authenticated;

commit;
