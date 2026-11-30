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

test('password recovery validates input and ends the temporary recovery session', async () => {
  const { PasswordRecovery } = await import('../src/auth/PasswordRecovery.ts');
  const methods = [];
  const recovery = new PasswordRecovery({ auth: {
    async verifyOtp(input) {
      methods.push(input.type);
      return { error: null };
    },
    async updateUser() {
      methods.push('update');
      return { error: null };
    },
    async signOut() {
      methods.push('signOut');
      return { error: null };
    }
  } });
  await assert.rejects(recovery.reset('ada@example.test', 'abc', 'long password'));
  await recovery.reset('ada@example.test', '123456', 'long password');
  assert.deepEqual(methods, ['recovery', 'update', 'signOut']);
});
