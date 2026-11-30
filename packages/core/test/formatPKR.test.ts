import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPKR } from '../src/schemes/formatPKR.ts';

test('PKR ledger amounts retain the stored paisa', () => {
  assert.match(formatPKR(1500.25), /1,500\.25$/);
  assert.match(formatPKR(3000.50), /3,000\.50$/);
});
