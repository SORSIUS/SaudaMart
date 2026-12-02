import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { AccountService } from '../../../packages/core/src/auth/AccountService.ts';
import { LedgerRepository } from '../../../packages/core/src/ledger/LedgerRepository.ts';
import { SchemeRepository } from '../../../packages/core/src/schemes/SchemeRepository.ts';
import { confirmSignup } from './confirmSignup.mjs';

test('two independently signed-in clients share the same account and ledger', { timeout: 45_000 }, async t => {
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

  const mobileSchemes = new SchemeRepository(mobile);
  const webSchemes = new SchemeRepository(web);
  const scheme = await mobileSchemes.create({ name: `Smoke ${stamp}`, amount: '1500.25', displayName: 'Owner' });
  assert.ok((await webSchemes.list()).some(row => row.id === scheme));

  const webLedger = new LedgerRepository(web);
  await webLedger.open(scheme, '2026-12-20');
  const mobileLedger = new LedgerRepository(mobile);
  await Promise.all([
    mobileLedger.pay(scheme, 1, mobileSession.user.id),
    webLedger.pay(scheme, 1, webSession.user.id)
  ]);
  const [recordedRound] = await webLedger.list(scheme);
  assert.equal(recordedRound.payments.length, 1);
  const original = recordedRound.payments[0];
  assert.equal(original.recorded_by, mobileSession.user.id);
  await webLedger.correctContribution(scheme, 1, webSession.user.id, original.entry_id);
  const [correctedRound] = await mobileLedger.list(scheme);
  assert.equal(correctedRound.payments.length, 0);
  assert.equal(correctedRound.contribution_corrections[0].id, original.entry_id);
  assert.equal(correctedRound.contribution_corrections[0].corrected_by, webSession.user.id);
  await mobileLedger.pay(scheme, 1, mobileSession.user.id);
  await webLedger.payout(scheme, 1, webSession.user.id);
  const [round] = await mobileLedger.list(scheme);
  assert.equal(round.payments.length, 1);
  const payout = Array.isArray(round.payouts) ? round.payouts[0] : round.payouts;
  assert.equal(Number(payout.amount), 1500.25);

  await mobileAccount.signOut();
  assert.ok((await webSchemes.list()).some(row => row.id === scheme));
});
