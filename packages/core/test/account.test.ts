import assert from 'node:assert/strict';
import test from 'node:test';
import { AccountService } from '../src/auth/AccountService.ts';

test('registration validates the display name and password confirmation, then sends only account fields', async () => {
  const calls = [];
  const account = new AccountService({ auth: {
    async signUp(input) {
      calls.push(input);
      return { data: { session: null }, error: null };
    }
  } });
  const input = { email: ' Ada@Example.test ', password: 'long password', confirmPassword: 'long password', displayName: '  Ada  ' };
  await assert.rejects(account.signUp({ ...input, password: 'short', confirmPassword: 'short' }));
  await assert.rejects(account.signUp({ ...input, confirmPassword: 'wrong' }), /Passwords must match/);
  await assert.rejects(account.signUp({ ...input, displayName: ' ' }), /Enter your display name/);
  assert.equal(await account.signUp(input), null);
  assert.deepEqual(calls, [{ email: 'ada@example.test', password: 'long password', options: { data: { display_name: 'Ada' } } }]);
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
