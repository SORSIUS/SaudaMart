import assert from 'node:assert/strict';
import test from 'node:test';
import guard from '../../../scripts/public-supabase-key.cjs';

const variable = 'PUBLIC_SUPABASE_KEY';
const keyForRole = (role: string) => ['fixture', Buffer.from(JSON.stringify({ role })).toString('base64url'), 'fixture'].join('.');

test('client build permits an empty setting, a publishable key and a legacy anon key', () => {
  for (const value of [undefined, '', 'sb_publishable_fixture', keyForRole('anon')]) {
    assert.doesNotThrow(() => guard.assertPublicSupabaseKey(value, variable));
  }
});

test('client build rejects privileged or malformed settings without including the value in the error', () => {
  for (const value of ['sb_' + 'secret_fixture', keyForRole('service_role'), 'invalid-fixture-key']) {
    assert.throws(() => guard.assertPublicSupabaseKey(value, variable), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /PUBLIC_SUPABASE_KEY/);
      assert.ok(!error.message.includes(value));
      return true;
    });
  }
});
