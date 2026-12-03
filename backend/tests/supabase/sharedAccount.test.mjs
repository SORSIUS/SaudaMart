import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { AccountService } from '../../../packages/core/src/auth/AccountService.ts';
import { confirmSignup } from './confirmSignup.mjs';

test('two independently signed-in clients share an account with independent sessions', { timeout: 45_000 }, async t => {
  const { SAUDAMART_SUPABASE_URL, SAUDAMART_SUPABASE_PUBLISHABLE_KEY, SAUDAMART_MAILPIT_URL } = process.env;
  assert.ok(SAUDAMART_SUPABASE_URL && SAUDAMART_SUPABASE_PUBLISHABLE_KEY && SAUDAMART_MAILPIT_URL,
    'Set SAUDAMART_SUPABASE_URL, SAUDAMART_SUPABASE_PUBLISHABLE_KEY and SAUDAMART_MAILPIT_URL from the local Supabase stack.');
  const api = new URL(SAUDAMART_SUPABASE_URL);
  const mail = new URL(SAUDAMART_MAILPIT_URL);
  for (const url of [api, mail]) {
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a local test stack.');
  }
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const mobile = createClient(api.origin, SAUDAMART_SUPABASE_PUBLISHABLE_KEY, options);
  const web = createClient(api.origin, SAUDAMART_SUPABASE_PUBLISHABLE_KEY, options);
  const mobileAccount = new AccountService(mobile);
  const webAccount = new AccountService(web);
  t.after(async () => {
    await Promise.allSettled([mobileAccount.signOut(), webAccount.signOut()]);
  });

  const stamp = randomUUID();
  const email = `smoke-${stamp}@example.com`;
  const password = randomUUID();
  assert.equal(await mobileAccount.signUp({ email, password, confirmPassword: password, displayName: 'Owner' }), null, 'Enable email confirmations.');
  await confirmSignup(mail, api, email);

  const mobileSession = await mobileAccount.signIn(email, password);
  const webSession = await webAccount.signIn(email, password);
  assert.ok(mobileSession && webSession);
  assert.equal(webSession.user.id, mobileSession.user.id);
  assert.equal(webSession.user.user_metadata.display_name, 'Owner');
  assert.notEqual(webSession.refresh_token, mobileSession.refresh_token);

  await mobileAccount.signOut();
  const { data: { session } } = await web.auth.getSession();
  assert.equal(session?.user.id, webSession.user.id);
});
