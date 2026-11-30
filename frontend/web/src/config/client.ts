import { PasswordRecovery } from '@rotating-savings-ledger/core/auth/PasswordRecovery';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createClient(url, key) : undefined;

export const recovery = url && key ? new PasswordRecovery(createClient(url, key, {
  auth: { storageKey: 'rotating-savings-ledger-password-recovery', persistSession: false, detectSessionInUrl: false, autoRefreshToken: false }
})) : undefined;
