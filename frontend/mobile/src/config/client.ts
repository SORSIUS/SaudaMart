import { PasswordRecovery } from '@saudamart/core/auth/PasswordRecovery';
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createClient(url, key, {
  auth: {
    storage: {
      getItem: SecureStore.getItemAsync,
      setItem: SecureStore.setItemAsync,
      removeItem: SecureStore.deleteItemAsync
    },
    detectSessionInUrl: false,
    autoRefreshToken: true,
    persistSession: true
  }
}) : undefined;

export const recovery = url && key ? new PasswordRecovery(createClient(url, key, {
  auth: { storageKey: 'saudamart-password-recovery', persistSession: false, detectSessionInUrl: false, autoRefreshToken: false }
})) : undefined;
