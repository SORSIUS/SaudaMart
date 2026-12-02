import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { AccountService } from '@rotating-savings-ledger/core/auth/AccountService';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';

export function AccountForm({ account }: { account: AccountService }) {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      const session = mode === 'signUp'
        ? await account.signUp({ email, password, displayName, confirmPassword })
        : await account.signIn(email, password);
      if (!session && mode === 'signUp') setMessage('Check your email to verify your account, then sign in.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>{mode === 'signIn' ? 'Sign in' : 'Create an account'}</Text>
    {mode === 'signUp' && <TextInput style={ui.input} accessibilityLabel="Display name" placeholder="Display name" autoComplete="nickname" value={displayName} onChangeText={setDisplayName} maxLength={80} />}
    <TextInput style={ui.input} accessibilityLabel="Email" placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
    <TextInput style={ui.input} accessibilityLabel="Password" placeholder="Password" autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} secureTextEntry value={password} onChangeText={setPassword} />
    {mode === 'signUp' && <TextInput style={ui.input} accessibilityLabel="Confirm password" placeholder="Confirm password" autoComplete="new-password" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} />}
    <Button disabled={busy} title={mode === 'signIn' ? 'Sign in' : 'Create account'} onPress={submit} />
    <Button variant="secondary" disabled={busy} title={mode === 'signIn' ? 'Create an account' : 'Back to sign in'} onPress={() => {
      setMode(mode === 'signIn' ? 'signUp' : 'signIn');
      setConfirmPassword('');
      setMessage('');
    }} />
    {!!message && <Text accessibilityLiveRegion="polite" style={ui.body}>{message}</Text>}
  </View>;
}
