alter table public.payments add column entry_id uuid not null default gen_random_uuid();

create table public.contribution_corrections (
  id uuid primary key,
  scheme_id uuid not null,
  round_no integer not null,
  member_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  recorded_at timestamptz not null,
  recorded_by uuid,
  corrected_at timestamptz not null default now(),
  corrected_by uuid not null,
  foreign key (scheme_id, round_no) references public.rounds,
  foreign key (scheme_id, round_no, member_id) references public.round_members,
  foreign key (scheme_id, recorded_by) references public.scheme_members,
  foreign key (scheme_id, corrected_by) references public.scheme_members
);

create index contribution_corrections_round_idx on public.contribution_corrections(scheme_id, round_no);
alter table public.contribution_corrections enable row level security;
revoke all on public.contribution_corrections from anon, authenticated;
grant select on public.contribution_corrections to authenticated;
create policy correction_read on public.contribution_corrections
  for select to authenticated using (private.is_member(scheme_id));

create function public.correct_contribution(
  p_scheme uuid, p_round integer, p_member uuid, p_entry uuid
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  original public.payments%rowtype;
begin
  if not private.is_owner(p_scheme) then
    raise exception 'Only the scheme owner can correct contributions' using errcode = '42501';
  end if;
  perform 1 from public.rounds where scheme_id = p_scheme and round_no = p_round for update;
  if not found then raise exception 'Round not found' using errcode = '22023'; end if;

  if exists (select 1 from public.contribution_corrections
      where scheme_id = p_scheme and round_no = p_round and member_id = p_member
        and id = p_entry) then
    return;
  end if;
  if exists (select 1 from public.payouts where scheme_id = p_scheme and round_no = p_round) then
    raise exception 'Contributions cannot be corrected after payout' using errcode = '22023';
  end if;

  delete from public.payments
    where scheme_id = p_scheme and round_no = p_round and member_id = p_member
      and entry_id = p_entry
    returning * into original;
  if not found then
    raise exception 'Contribution changed. Refresh the ledger and try again.' using errcode = '22023';
  end if;
  insert into public.contribution_corrections
    (id, scheme_id, round_no, member_id, amount, recorded_at, recorded_by, corrected_by)
    values (original.entry_id, original.scheme_id, original.round_no, original.member_id, original.amount,
      original.recorded_at, original.recorded_by, auth.uid());
end;
$$;

revoke all on function public.correct_contribution(uuid, integer, uuid, uuid) from public, anon, authenticated;
grant execute on function public.correct_contribution(uuid, integer, uuid, uuid) to authenticated;
