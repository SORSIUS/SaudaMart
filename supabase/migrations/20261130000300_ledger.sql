create table public.rounds (
  scheme_id uuid not null references public.schemes(id),
  round_no integer not null check (round_no > 0),
  due_date date not null,
  contribution_amount numeric(12,2) not null,
  primary key (scheme_id, round_no)
);

create table public.round_members (
  scheme_id uuid not null,
  round_no integer not null,
  member_id uuid not null,
  primary key (scheme_id, round_no, member_id),
  foreign key (scheme_id, round_no) references public.rounds,
  foreign key (scheme_id, member_id) references public.scheme_members
);

create table public.payments (
  scheme_id uuid not null,
  round_no integer not null,
  member_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  recorded_at timestamptz not null default now(),
  primary key (scheme_id, round_no, member_id),
  foreign key (scheme_id, round_no, member_id) references public.round_members
);

create table public.payouts (
  scheme_id uuid not null,
  round_no integer not null,
  recipient_id uuid not null,
  amount numeric(16,2) not null check (amount > 0),
  recorded_at timestamptz not null default now(),
  primary key (scheme_id, round_no),
  foreign key (scheme_id, round_no, recipient_id) references public.round_members
);

alter table public.rounds enable row level security;
alter table public.round_members enable row level security;
alter table public.payments enable row level security;
alter table public.payouts enable row level security;
revoke all on public.rounds, public.round_members, public.payments, public.payouts from anon, authenticated;
grant select on public.rounds, public.round_members, public.payments, public.payouts to authenticated;
create policy round_read on public.rounds for select to authenticated using (private.is_member(scheme_id));
create policy round_member_read on public.round_members for select to authenticated using (private.is_member(scheme_id));
create policy payment_read on public.payments for select to authenticated using (private.is_member(scheme_id));
create policy payout_read on public.payouts for select to authenticated using (private.is_member(scheme_id));

create function public.open_round(p_scheme uuid, p_due date) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  next_round integer;
  contribution numeric;
begin
  if not private.is_owner(p_scheme) then
    raise exception 'Only the scheme owner can open rounds' using errcode = '42501';
  end if;
  select contribution_amount into contribution from public.schemes where id = p_scheme for update;
  select coalesce(max(round_no), 0) + 1 into next_round from public.rounds where scheme_id = p_scheme;
  insert into public.rounds values(p_scheme, next_round, p_due, contribution);
  insert into public.round_members(scheme_id, round_no, member_id)
    select scheme_id, next_round, user_id from public.scheme_members where scheme_id = p_scheme;
  return next_round;
end;
$$;

create function public.record_payment(p_scheme uuid, p_round integer, p_member uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare contribution numeric;
begin
  if not private.is_owner(p_scheme) then
    raise exception 'Only the scheme owner can record payments' using errcode = '42501';
  end if;
  select contribution_amount into contribution from public.rounds
    where scheme_id = p_scheme and round_no = p_round for update;
  if not found then raise exception 'Round not found' using errcode = '22023'; end if;
  insert into public.payments(scheme_id, round_no, member_id, amount)
    values(p_scheme, p_round, p_member, contribution) on conflict do nothing;
end;
$$;

create function public.record_payout(p_scheme uuid, p_round integer, p_recipient uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  expected bigint;
  received bigint;
  total numeric;
  previous_recipient uuid;
begin
  if not private.is_owner(p_scheme) then
    raise exception 'Only the scheme owner can record payouts' using errcode = '42501';
  end if;
  perform 1 from public.rounds where scheme_id = p_scheme and round_no = p_round for update;
  if not found then raise exception 'Round not found' using errcode = '22023'; end if;
  select recipient_id into previous_recipient from public.payouts
    where scheme_id = p_scheme and round_no = p_round;
  if found then
    if previous_recipient = p_recipient then return; end if;
    raise exception 'This round already has a payout' using errcode = '22023';
  end if;
  select count(*) into expected from public.round_members where scheme_id = p_scheme and round_no = p_round;
  select count(*), sum(amount) into received, total from public.payments
    where scheme_id = p_scheme and round_no = p_round;
  if expected = 0 or received <> expected then
    raise exception 'Record every contribution before paying out' using errcode = '22023';
  end if;
  insert into public.payouts(scheme_id, round_no, recipient_id, amount)
    values(p_scheme, p_round, p_recipient, total);
end;
$$;

revoke all on function public.open_round(uuid, date), public.record_payment(uuid, integer, uuid),
  public.record_payout(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.open_round(uuid, date), public.record_payment(uuid, integer, uuid),
  public.record_payout(uuid, integer, uuid) to authenticated;
