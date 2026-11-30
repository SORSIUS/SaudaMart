import { useCallback, useEffect, useState } from 'react';
import { AppState, Button, Text, TextInput, View } from 'react-native';
import { errorMessage } from '@hisaab/core/auth/errorMessage';
import { formatPKR } from '@hisaab/core/schemes/formatPKR';
import type { SchemeRepository } from '@hisaab/core/schemes/SchemeRepository';

export function SchemeDashboard({ repository }: { repository: SchemeRepository }) {
  const [schemes, setSchemes] = useState<Awaited<ReturnType<SchemeRepository['list']>>>();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setSchemes(await repository.list());
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [repository]);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      await repository.create({ name, amount, displayName });
      setName('');
      setAmount('');
      setDisplayName('');
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header">Your schemes</Text>
    {schemes?.length === 0 && <Text>Create your first savings scheme.</Text>}
    {schemes?.map(scheme => <Text key={scheme.id}>{scheme.name} · {formatPKR(scheme.contribution_amount)} per round</Text>)}
    <Button title="Refresh schemes" onPress={refresh} />
    <Text accessibilityRole="header">Create a scheme</Text>
    <TextInput accessibilityLabel="Scheme name" placeholder="Scheme name" value={name} onChangeText={setName} maxLength={100} />
    <TextInput accessibilityLabel="Your display name" placeholder="Your display name" value={displayName} onChangeText={setDisplayName} maxLength={80} />
    <TextInput accessibilityLabel="Contribution per round (PKR)" placeholder="Contribution per round (PKR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
    <Button title="Create scheme" disabled={busy} onPress={submit} />
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
