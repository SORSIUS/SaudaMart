create function public.revoke_scheme_invites(p_scheme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_owner(p_scheme) then
    raise exception 'Only the scheme owner can revoke invitations' using errcode = '42501';
  end if;
  delete from private.scheme_invites where scheme_id = p_scheme;
end;
$$;

revoke all on function public.revoke_scheme_invites(uuid) from public, anon, authenticated;
grant execute on function public.revoke_scheme_invites(uuid) to authenticated;
