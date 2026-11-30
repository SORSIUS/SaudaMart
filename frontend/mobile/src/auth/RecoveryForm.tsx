import { Button, Text, TextInput, View } from 'react-native';
import type { PasswordRecovery } from '@rotating-savings-ledger/core/auth/PasswordRecovery';
import { useRecovery } from '@rotating-savings-ledger/core/auth/useRecovery';

export function RecoveryForm({ recovery, onBack }: { recovery: PasswordRecovery; onBack: (reset: boolean) => void }) {
  const state = useRecovery(recovery);
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header">Reset password</Text>
    <TextInput accessibilityLabel="Email" placeholder="Email" autoCapitalize="none" keyboardType="email-address" editable={!state.sent} value={state.email} onChangeText={state.setEmail} />
    {state.sent && <>
      <TextInput accessibilityLabel="Email code" placeholder="Email code" keyboardType="number-pad" autoComplete="one-time-code" value={state.code} onChangeText={state.setCode} />
      <TextInput accessibilityLabel="New password" placeholder="New password" secureTextEntry autoComplete="new-password" value={state.password} onChangeText={state.setPassword} />
    </>}
    <Button title={state.sent ? 'Set password' : 'Send reset code'} disabled={state.busy} onPress={() => state.submit(() => onBack(true))} />
    <Button title="Back to sign in" disabled={state.busy} onPress={() => onBack(false)} />
    <Text accessibilityLiveRegion="polite">{state.message}</Text>
  </View>;
}
