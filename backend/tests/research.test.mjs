import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createDatabase } from './createDatabase.mjs';

const vector = axis => JSON.stringify(Array.from({ length: 384 }, (_, index) => index === axis ? 1 : 0));

test('supplier evidence, quotas and reviews remain tenant scoped', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = randomUUID(), outsider = randomUUID(), buyer = randomUUID();
  for (const [id, email] of [[owner, 'owner'], [outsider, 'outside'], [buyer, 'buyer']]) {
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, email + '@example.test']);
  }
  const as = async id => {
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  };
  const rpc = async (name, ...args) => {
    const result = await db.query('select public.marketplace_' + name + '(' + args.map((_, i) => '$' + (i + 1)).join(',') + ') value', args);
    return result.rows[0].value;
  };
  await as(owner);
  const business = await rpc('create_business', randomUUID(), 'Shop Legal', 'Shop');
  assert.equal((await rpc('research_workspace', business)).plan, 'free');
  const invite = await rpc('invite_staff', business, 'buyer@example.test', 'purchaser');
  const tea = {product_code: 'TEA100', product: 'Black tea'};
  const rice = {product_code: 'RICE1', product: 'Rice'};
  const reserved = await rpc('research_reserve', business, 'import');
  // This unrelated product has 0.60 cosine similarity to the tea query.
  const looseMatch = JSON.stringify([3, 4, ...Array(382).fill(0)]);
  const id = await rpc('research_import', business, reserved, 'supply.csv', JSON.stringify([rice, tea]), [looseMatch, vector(0)]);
  await assert.rejects(rpc('research_import', business, reserved, 'other.csv', JSON.stringify([tea]), [vector(0)]), { code: 'PT409' });
  const run = await rpc('research_reserve', business, 'run');
  const matches = await rpc('research_find', business, run, vector(0), null);
  assert.deepEqual(matches.map(row => row.product_code), ['TEA100']);
  assert.equal((await rpc('research_find', business, run, vector(0), 'RICE1'))[0].sheet_id, id);
  assert.equal((await rpc('research_find', business, run, vector(1), 'TEA100'))[0].sheet_id, id);
  await as(outsider);
  await assert.rejects(rpc('research_workspace', business), { code: '42501' });
  await assert.rejects(rpc('research_find', business, run, vector(0), null), { code: '42501' });
  await as(buyer);
  await rpc('accept_invite', invite.code);
  await assert.rejects(rpc('research_import', business, reserved, 'bad.csv', JSON.stringify([tea]), [vector(0)]), { code: '42501' });
  await assert.rejects(rpc('research_approve', business, run), { code: '42501' });
  await as(owner);
  const envelope = JSON.stringify({data: {offers: [{sheet_id:id,revision:1}]}});
  await rpc('research_finish', business, run, 'draft', envelope);
  assert.equal(await rpc('research_import', business, await rpc('research_reserve', business, 'import'), 'supply.csv', JSON.stringify([tea]), [vector(0)]), id);
  await assert.rejects(rpc('research_approve', business, run), { code: 'PT409' });
  assert.equal((await rpc('research_workspace', business)).sheets[0].offers, 1);
  const second = await rpc('research_reserve', business, 'run');
  await rpc('research_finish', business, second, 'draft', JSON.stringify({data: {offers: [{sheet_id:id,revision:2}]}}));
  await rpc('research_approve', business, second);
  assert.equal((await rpc('research_workspace', business)).drafts[0].status, 'approved');
  await rpc('research_delete', business, id);
  assert.deepEqual((await rpc('research_workspace', business)).sheets, []);
  for (let i = 2; i < 20; i++) await rpc('research_reserve', business, 'run');
  await assert.rejects(rpc('research_reserve', business, 'run'), { code: 'PT429' });
  await db.exec('reset role');
  await db.query("select marketplace.require_profile()");
  await db.query("insert into marketplace.platform_roles(user_id,role) values($1,'ops')", [owner]);
  await as(owner);
  assert.equal((await rpc('me')).can_manage_plans, true);
  await as(buyer);
  await assert.rejects(rpc('research_admin', 'Shop'), { code: '42501' });
  await assert.rejects(rpc('research_set_plan', business, 30), { code: '42501' });
  await as(owner);
  await rpc('research_set_plan', business, 30);
  const plans = await rpc('research_admin', 'shop');
  assert.equal(plans[0].plan, 'pro');
  assert.equal(plans[0].runs_used, 20);
  assert.equal('sheets' in plans[0], false);
  assert.equal((await rpc('research_workspace', business)).plan, 'pro');
  await rpc('research_reserve', business, 'run');
  await db.exec('reset role');
  await db.query("update marketplace.research_subscriptions set starts_at=now()-interval '31 days', pro_until=now()-interval '1 day' where business_id=$1", [business]);
  await as(owner);
  await assert.rejects(rpc('research_reserve', business, 'run'), { code: 'PT429' });
  await rpc('research_set_plan', business, 0);
  assert.equal((await rpc('research_admin', business))[0].pro_until, null);
});
