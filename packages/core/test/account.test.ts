import assert from 'node:assert/strict';
import test from 'node:test';
import { AccountService } from '../src/auth/AccountService.ts';

test('registration validates passwords and normalizes the account email', async () => {
  const calls = [];
  const account = new AccountService({ auth: {
    async signUp(input) {
      calls.push(input);
      return { data: { session: null }, error: null };
    }
  } });
  await assert.rejects(account.authenticate('signUp', 'ada@example.test', 'short'));
  assert.equal(await account.authenticate('signUp', ' Ada@Example.test ', 'long password'), null);
  assert.deepEqual(calls, [{ email: 'ada@example.test', password: 'long password' }]);
});
