-- Older entries keep their timestamps and have an unknown recorder.
alter table public.payments add column recorded_by uuid,
  add foreign key (scheme_id, recorded_by) references public.scheme_members;
alter table public.payouts add column recorded_by uuid,
  add foreign key (scheme_id, recorded_by) references public.scheme_members;

create or replace function public.record_payment(p_scheme uuid, p_round integer, p_member uuid) returns void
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
  insert into public.payments(scheme_id, round_no, member_id, amount, recorded_by)
    values(p_scheme, p_round, p_member, contribution, auth.uid()) on conflict do nothing;
end;
$$;

create or replace function public.record_payout(p_scheme uuid, p_round integer, p_recipient uuid) returns void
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
  insert into public.payouts(scheme_id, round_no, recipient_id, amount, recorded_by)
    values(p_scheme, p_round, p_recipient, total, auth.uid());
end;
$$;
