create function public.agent_ledger_summary(p_scheme uuid) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'currency', scheme.currency,
    'rounds', coalesce((
      select jsonb_agg(to_jsonb(recent) order by recent.round_no desc)
      from (
        select round.round_no, round.due_date, round.contribution_amount,
          (select count(*) from public.round_members rm
            where rm.scheme_id = p_scheme and rm.round_no = round.round_no) as participants,
          (select count(*) from public.payments pay
            where pay.scheme_id = p_scheme and pay.round_no = round.round_no) as paid,
          (select amount from public.payouts
            where scheme_id = p_scheme and round_no = round.round_no) as payout_amount
        from public.rounds round
        where round.scheme_id = p_scheme
        order by round.round_no desc limit 12
      ) recent
    ), '[]'::jsonb)
  )
  from public.schemes scheme where scheme.id = p_scheme;
$$;
revoke all on function public.agent_ledger_summary(uuid) from public, anon, authenticated;
grant execute on function public.agent_ledger_summary(uuid) to authenticated;
