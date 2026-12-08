begin;

-- Supabase access tokens can remain valid after an Auth administrator bans an account.
-- Check the current account state at the database boundary, including direct RPC access.
create function marketplace.current_auth_account_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u where u.id = (select auth.uid())
      and u.email_confirmed_at is not null and nullif(btrim(u.email), '') is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  )
$$;

revoke all on function marketplace.current_auth_account_allowed() from public, anon, authenticated;
grant execute on function marketplace.current_auth_account_allowed() to authenticated;

create or replace function marketplace.active_membership(p_business uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.id
    from marketplace.memberships m
    join marketplace.businesses b on b.id = m.business_id
    join marketplace.profiles p on p.user_id = m.user_id
   where m.business_id = p_business and m.user_id = (select auth.uid())
     and m.status = 'active' and b.status = 'active' and p.account_status = 'active'
     and (select marketplace.current_auth_account_allowed())
$$;

create or replace function marketplace.require_profile()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  name text;
begin
  if not marketplace.current_auth_account_allowed() then
    raise exception 'A verified account is required' using errcode = '42501';
  end if;
  select left(nullif(btrim(raw_user_meta_data ->> 'display_name'), ''), 100) into name
    from auth.users where id = actor;
  insert into marketplace.profiles(user_id, display_name)
    values (actor, coalesce(name, 'SaudaMart member')) on conflict (user_id) do nothing;
  if not exists (select 1 from marketplace.profiles where user_id = actor and account_status = 'active') then
    raise exception 'Account is unavailable' using errcode = '42501';
  end if;
  return actor;
end;
$$;

alter policy marketplace_profile_self on marketplace.profiles to authenticated using (
  user_id = (select auth.uid()) and account_status = 'active'
  and (select marketplace.current_auth_account_allowed())
);

commit;
