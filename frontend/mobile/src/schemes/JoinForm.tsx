import { useState } from 'react';
import { Button, Text, TextInput, View } from 'react-native';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';

export function JoinForm({ repository, onJoined }: { repository: MembershipRepository; onJoined: () => Promise<void> }) {
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    setMessage('');
    try {
      await repository.join(code, displayName);
      setCode('');
      setDisplayName('');
      await onJoined();
      setMessage('You joined the scheme.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header">Join a scheme</Text>
    <TextInput accessibilityLabel="Invitation code" placeholder="Invitation code" value={code} onChangeText={setCode} autoCapitalize="none" maxLength={36} />
    <TextInput accessibilityLabel="Your display name" placeholder="Your display name" value={displayName} onChangeText={setDisplayName} maxLength={80} />
    <Button title="Join scheme" disabled={busy} onPress={join} />
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
