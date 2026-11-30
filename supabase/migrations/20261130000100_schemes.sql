create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.schemes (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  name text not null check (length(trim(name)) between 1 and 100),
  currency text not null default 'PKR' check (currency = 'PKR'),
  contribution_amount numeric(12,2) not null check (contribution_amount > 0),
  created_at timestamptz not null default now()
);

create table public.scheme_members (
  scheme_id uuid not null references public.schemes(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  role text not null check (role in ('owner', 'member')),
  primary key (scheme_id, user_id)
);
create index scheme_members_user_idx on public.scheme_members(user_id);

create function private.is_member(p_scheme uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.scheme_members
    where scheme_id = p_scheme and user_id = auth.uid());
$$;

revoke all on function private.is_member(uuid) from public;
grant execute on function private.is_member(uuid) to authenticated;

alter table public.schemes enable row level security;
alter table public.scheme_members enable row level security;
revoke all on public.schemes, public.scheme_members from anon, authenticated;
grant select on public.schemes, public.scheme_members to authenticated;

create policy scheme_read on public.schemes for select to authenticated using (private.is_member(id));
create policy member_read on public.scheme_members for select to authenticated using (private.is_member(scheme_id));

create function public.create_scheme(p_name text, p_amount numeric, p_display_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  new_id uuid;
begin
  if actor is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 9999999999.99
     or p_amount <> trunc(p_amount, 2) then
    raise exception 'Enter a valid contribution amount' using errcode = '22023';
  end if;
  insert into public.schemes(created_by, name, contribution_amount)
    values(actor, trim(p_name), p_amount) returning id into new_id;
  insert into public.scheme_members(scheme_id, user_id, display_name, role)
    values(new_id, actor, trim(p_display_name), 'owner');
  return new_id;
end;
$$;

revoke all on function public.create_scheme(text, numeric, text) from public, anon, authenticated;
grant execute on function public.create_scheme(text, numeric, text) to authenticated;
