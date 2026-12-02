import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabase } from './createDatabase.mjs';

test('inventory is private and stock changes reject overdraws and stale retries', async t => {
  const db = await createDatabase();
  t.after(() => db.close());
  const owner = '11111111-1111-1111-1111-111111111111';
  const other = '22222222-2222-2222-2222-222222222222';
  await db.query('insert into auth.users values ($1), ($2)', [owner, other]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  const insert = "insert into stock_items(name, code, unit, unit_price, quantity, low_stock) values ('Tea', $1, 'cartons', $2, 5, 2) returning id";
  const { rows: [{ id }] } = await db.query(insert, ['TEA-01', '450.25']);

  await assert.rejects(db.query(insert, ['tea-01', '450.25']), /duplicate key/);
  await assert.rejects(db.query(insert, ['TEA-02', '450.255']), /check constraint/);
  await assert.rejects(db.query('update stock_items set quantity = 20 where id = $1', [id]), /permission denied/);
  await db.query('update stock_items set unit_price = 455.25 where id = $1', [id]);
  await db.query('select adjust_stock($1, 0, -3)', [id]);
  await assert.rejects(db.query('select adjust_stock($1, 0, -3)', [id]), /Stock changed/);
  await assert.rejects(db.query('select adjust_stock($1, 1, -3)', [id]), /not enough stock/);
  await db.query('select adjust_stock($1, 1, 10)', [id]);
  const { rows: [item] } = await db.query('select quantity, stock_revision::integer, unit_price::text from stock_items');
  assert.deepEqual(item, { quantity: 12, stock_revision: 2, unit_price: '455.25' });

  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [other]);
  assert.equal((await db.query('select id from stock_items')).rows.length, 0);
  await assert.rejects(db.query(
    "insert into stock_items(owner_id, name, unit, unit_price, quantity, low_stock) values ($1, 'Hidden', 'cartons', 0, 0, 0)",
    [owner]
  ), /row-level security/);
  assert.equal((await db.query("update stock_items set name = 'Hidden' where id = $1 returning id", [id])).rows.length, 0);
  await assert.rejects(db.query('select adjust_stock($1, 2, 5)', [id]), /unavailable/);
  await db.query(insert, ['TEA-01', '99']);
  assert.equal((await db.query('select id from stock_items')).rows.length, 1);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from stock_items'), /permission denied/);
});
