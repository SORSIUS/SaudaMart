import { useState } from 'react';
import { Button, Text, TextInput, View } from 'react-native';
import { AccountService } from '@rotating-savings-ledger/core/auth/AccountService';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';

export function AccountForm({ account }: { account: AccountService }) {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      const session = await account.authenticate(mode, email, password);
      if (!session && mode === 'signUp') setMessage('Check your email to verify your account, then sign in.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <View style={{ gap: 12 }}>
    <TextInput accessibilityLabel="Email" placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
    <TextInput accessibilityLabel="Password" placeholder="Password" autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} secureTextEntry value={password} onChangeText={setPassword} />
    <Button disabled={busy} title={mode === 'signIn' ? 'Sign in' : 'Create account'} onPress={submit} />
    <Button disabled={busy} title={mode === 'signIn' ? 'Create an account' : 'Back to sign in'} onPress={() => {
      setMode(mode === 'signIn' ? 'signUp' : 'signIn');
      setMessage('');
    }} />
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
