-- Explicit relationships let PostgREST embed the payment and payout rows under a round.
alter table public.payments add constraint payments_round_fkey
  foreign key (scheme_id, round_no) references public.rounds;
alter table public.payouts add constraint payouts_round_fkey
  foreign key (scheme_id, round_no) references public.rounds;
