create table private.scheme_invites (
  code uuid primary key default gen_random_uuid(),
  scheme_id uuid not null references public.schemes(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create function private.is_owner(p_scheme uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.scheme_members
    where scheme_id = p_scheme and user_id = auth.uid() and role = 'owner');
$$;
revoke all on function private.is_owner(uuid) from public;

create function public.invite_member(p_scheme uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare new_code uuid;
begin
  if not private.is_owner(p_scheme) then
    raise exception 'Only the scheme owner can invite members' using errcode = '42501';
  end if;
  insert into private.scheme_invites(scheme_id) values(p_scheme) returning code into new_code;
  return new_code;
end;
$$;

create function public.join_scheme(p_code uuid, p_display_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare target_scheme uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from private.scheme_invites where code = p_code and expires_at > now()
    returning scheme_id into target_scheme;
  if target_scheme is null then raise exception 'Invitation is invalid, used or expired' using errcode = '22023'; end if;
  insert into public.scheme_members(scheme_id, user_id, display_name, role)
    values(target_scheme, auth.uid(), trim(p_display_name), 'member');
  return target_scheme;
end;
$$;

revoke all on function public.invite_member(uuid), public.join_scheme(uuid, text) from public, anon, authenticated;
grant execute on function public.invite_member(uuid), public.join_scheme(uuid, text) to authenticated;
