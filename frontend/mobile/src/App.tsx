import { Button } from './ui/Button';
import { ui } from './ui/theme';
import { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';
import { useEffect, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, Text, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { AccountService } from '@rotating-savings-ledger/core/auth/AccountService';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import { subscribeSession } from '@rotating-savings-ledger/core/auth/subscribeSession';
import { AccountForm } from './auth/AccountForm';
import { SchemeDashboard } from './schemes/SchemeDashboard';
import { SchemeRepository } from '@rotating-savings-ledger/core/schemes/SchemeRepository';
import { RecoveryForm } from './auth/RecoveryForm';
import { client, recovery } from './config/client';
import { LedgerPreview } from './preview/LedgerPreview';
import { InventoryRepository } from '@rotating-savings-ledger/core/inventory/InventoryRepository';
import { InventoryPanel } from './inventory/InventoryPanel';

const ledger = client && new LedgerRepository(client);
const membership = client && new MembershipRepository(client);
const schemes = client && new SchemeRepository(client);
const account = client && new AccountService(client);
const inventory = client && new InventoryRepository(client);

export function App() {
  const [session, setSession] = useState<Session | null>();
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState('');
  const [inventoryUser, setInventoryUser] = useState<string>();
  const name = session?.user.user_metadata.display_name;
  const showInventory = !!session && inventoryUser === session.user.id;
  useEffect(() => {
    if (!client) return;
    const auth = client.auth;
    const unsubscribe = subscribeSession(client, setSession);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    });
    return () => {
      unsubscribe();
      subscription.remove();
      void auth.stopAutoRefresh();
    };
  }, []);

  return <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <StatusBar barStyle="dark-content" />
    <ScrollView contentContainerStyle={[ui.content, { paddingTop: Platform.OS === 'ios' ? 64 : (StatusBar.currentHeight ?? 20) + 12 }]} keyboardShouldPersistTaps="handled">
    <View style={ui.hero}>
      <Text accessibilityRole="header" style={ui.title}>Rotating Savings Ledger</Text>
      <Text style={ui.subtitle}>{session ? session.user.email : 'See what’s due and keep a shared record of contributions and payouts.'}</Text>
    </View>
    {!account || !schemes || !membership || !ledger || !inventory ? (
      __DEV__ ? <LedgerPreview /> : <Text style={ui.body}>Configure the Supabase URL and publishable key to connect.</Text>
    )
      : session === undefined ? <Text>Loading account…</Text>
      : session ? <>
        <Button variant="secondary" title="Sign out" onPress={() => account.signOut()
          .then(() => setInventoryUser(undefined)).catch(error => setMessage(errorMessage(error)))} />
        <Text accessibilityLiveRegion="polite">{message}</Text>
        <View style={ui.row}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: !showInventory }}
            style={[ui.segment, !showInventory && ui.schemeSelected]} onPress={() => setInventoryUser(undefined)}>
            <Text style={ui.strong}>Savings ledger</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: showInventory }}
            style={[ui.segment, showInventory && ui.schemeSelected]} onPress={() => setInventoryUser(session.user.id)}>
            <Text style={ui.strong}>Inventory</Text>
          </Pressable>
        </View>
        {showInventory ? <InventoryPanel key={session.user.id} repository={inventory} userId={session.user.id} />
          : <SchemeDashboard key={session.user.id} repository={schemes} membership={membership} ledger={ledger}
            userId={session.user.id} defaultDisplayName={typeof name === 'string' ? name.slice(0, 80) : ''} />}
      </> : reset && recovery ? <RecoveryForm recovery={recovery} onBack={changed => {
        setReset(false);
        setMessage(changed ? 'Password updated. Sign in with your new password.' : '');
      }} /> : <>
        <AccountForm account={account} />
        {recovery && <Button variant="secondary" title="Forgot password?" onPress={() => setReset(true)} />}
        <Text accessibilityLiveRegion="polite">{message}</Text>
      </>}
    </ScrollView>
  </KeyboardAvoidingView>;
}
