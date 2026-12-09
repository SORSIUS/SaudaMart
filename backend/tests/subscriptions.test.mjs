import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createDatabase } from './createDatabase.mjs';

test('promotional Pro activation, expiry, authorization, quotas, and cancellation', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = randomUUID(), purchaser = randomUUID(), otherOwner = randomUUID();
  for (const [id, email] of [[owner,'owner'], [purchaser,'staff'], [otherOwner,'other']]) {
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, email + '@example.test']);
  }
  async function as(id) {
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  }
  async function rpc(name, ...args) {
    const result = await db.query('select public.marketplace_' + name + '(' +
      args.map((_, index) => '$' + (index + 1)).join(',') + ') value', args);
    return result.rows[0].value;
  }
  await as(owner);
  const workspace = await rpc('create_business', randomUUID(), 'Legal Shop', 'Shop');
  const second = await rpc('create_business', randomUUID(), 'Second Legal', 'Second Shop');
  const invite = await rpc('invite_staff', workspace, 'staff@example.test', 'purchaser');
  const free = await rpc('research_workspace', workspace);
  assert.equal(free.subscription.status, 'free');
  assert.equal(free.subscription.remaining_days, 0);
  assert.equal(free.run_limit, 20);
  await assert.rejects(rpc('research_reserve_for_goal', workspace, 'lowest_unit_cost'), { code: 'PT403' });
  assert.equal((await rpc('research_workspace', workspace)).runs_used, 0);
  await rpc('research_reserve_for_goal', workspace, 'lowest_total');

  await as(purchaser);
  await rpc('accept_invite', invite.code);
  await assert.rejects(rpc('research_redeem', workspace, 'Suleiman'), { code: '42501' });
  await assert.rejects(rpc('research_cancel_renewal', workspace), { code: '42501' });

  await as(owner);
  assert.equal((await rpc('research_redeem', workspace, 'wrong-code')).outcome, 'invalid');
  const activated = await rpc('research_redeem', workspace, '  SULEIMAN  ');
  assert.equal(activated.outcome, 'activated');
  const info = activated.subscription;
  assert.equal(info.source, 'promotion');
  assert.equal(info.status, 'active');
  assert.equal(info.renewal, 'none');
  assert.equal(info.remaining_days, 30);
  assert.equal(Date.parse(info.ends_at) - Date.parse(info.starts_at), 30 * 86400 * 1000);
  assert.equal(Date.parse(info.as_of), Date.parse(info.starts_at));
  assert.equal((await rpc('research_redeem', workspace, 'Suleiman')).outcome, 'already_redeemed');
  assert.equal((await rpc('research_redeem', second, 'Suleiman')).outcome, 'already_redeemed');
  assert.equal((await rpc('research_workspace', second)).plan, 'free');
  const pro = await rpc('research_workspace', workspace);
  assert.deepEqual([pro.run_limit, pro.import_limit, pro.sheet_limit, pro.runs_used], [200, 80, 20, 1]);
  const embedding = JSON.stringify(Array.from({ length: 384 }, (_, index) => index === 0 ? 1 : 0));
  await db.exec('reset role');
  await db.query(`
    with sheets as (
      insert into marketplace.supplier_sheets (business_id, name, indexed_at)
      select $1, 'Supplier ' || series || '.csv', now() + make_interval(secs => series)
      from generate_series(1, 6) series returning id
    )
    insert into marketplace.supplier_offers (sheet_id, product_code, facts, embedding)
    select id, 'TEA100', '{"product_code":"TEA100","product":"Black tea"}', $2::extensions.vector(384) from sheets
  `, [workspace, embedding]);
  await as(purchaser);
  await rpc('research_reserve_for_goal', workspace, 'lowest_unit_cost');

  await as(owner);
  const cancelled = await rpc('research_cancel_renewal', workspace);
  assert.equal(cancelled.renewal, 'cancelled');
  assert.equal(cancelled.status, 'active');
  assert.equal(cancelled.ends_at, info.ends_at);
  assert.equal(cancelled.history.length, 2);
  assert.equal((await rpc('research_cancel_renewal', workspace)).history.length, 2);
  const run = await rpc('research_reserve_for_goal', workspace, 'lowest_unit_cost');
  const search = () => rpc('research_find', workspace, run,
    embedding, 'TEA100');
  assert.equal((await search()).length, 6);

  await db.exec('reset role');
  await db.query("update marketplace.research_subscriptions set starts_at = now()-interval '31 days', pro_until = now()-interval '1 day' where business_id=$1", [workspace]);
  await as(owner);
  const expired = await rpc('research_workspace', workspace);
  assert.deepEqual([expired.plan, expired.subscription.status, expired.subscription.remaining_days, expired.runs_used],
    ['free','expired',0,3]);
  assert.equal(expired.sheets.length, 6);
  assert.deepEqual(expired.sheets.filter(sheet => !sheet.searchable).map(sheet => sheet.name), ['Supplier 1.csv']);
  assert.equal((await search()).length, 5);
  await assert.rejects(rpc('research_reserve_for_goal', workspace, 'lowest_unit_cost'), { code: 'PT403' });
  await rpc('research_reserve_for_goal', workspace, 'lowest_total');
  assert.equal((await rpc('research_redeem', workspace, 'Suleiman')).outcome, 'already_redeemed');
  await db.exec('reset role');
  await db.query('update marketplace.research_usage set runs = 25 where business_id=$1', [workspace]);
  await as(owner);
  await assert.rejects(rpc('research_reserve_for_goal', workspace, 'lowest_total'), { code: 'PT429' });

  await as(otherOwner);
  const other = await rpc('create_business', randomUUID(), 'Other Legal', 'Other Shop');
  await assert.rejects(rpc('research_workspace', workspace), { code: '42501' });
  await assert.rejects(rpc('research_redeem', workspace, 'Suleiman'), { code: '42501' });
  await assert.rejects(db.query('select code_digest from marketplace.research_promotions'), { code: '42501' });
  for (let i = 0; i < 10; i++) {
    assert.equal((await rpc('research_redeem', other, 'wrong')).outcome, 'invalid');
  }
  assert.equal((await rpc('research_redeem', other, 'Suleiman')).outcome, 'rate_limited');
  await db.exec('reset role');
  await db.query("update marketplace.research_promo_attempts set window_started = now() - interval '16 minutes' where actor_id=$1", [otherOwner]);
  await db.exec("update marketplace.research_promotions set enabled = false where id = 'launch-pro'");
  await as(otherOwner);
  assert.equal((await rpc('research_redeem', other, 'Suleiman')).outcome, 'invalid');
  await db.exec('reset role');
  await db.exec("update marketplace.research_promotions set enabled = true, duration_days = 7, code_digest = sha256(convert_to('replacement','UTF8')) where id = 'launch-pro'");
  await as(otherOwner);
  assert.equal((await rpc('research_redeem', other, 'Suleiman')).outcome, 'invalid');
  assert.equal((await rpc('research_redeem', other, 'Replacement')).subscription.remaining_days, 7);
});
