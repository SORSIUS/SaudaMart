import type { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';
import { MemberPanel } from './MemberPanel';
import { JoinForm } from './JoinForm';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Button, Text, TextInput, View } from 'react-native';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';
import type { SchemeRepository } from '@rotating-savings-ledger/core/schemes/SchemeRepository';

export function SchemeDashboard({ repository, membership, ledger, userId }: { repository: SchemeRepository; membership: MembershipRepository; ledger: LedgerRepository; userId: string }) {
  const [selected, setSelected] = useState<string>();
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
    {schemes?.map(scheme => <Button key={scheme.id} title={scheme.name + " · " + formatPKR(scheme.contribution_amount)} onPress={() => setSelected(scheme.id)} />)}
    <Button title="Refresh schemes" onPress={refresh} />
    {selected && <MemberPanel key={selected} repository={membership} ledger={ledger} schemeId={selected} userId={userId} />}
    <JoinForm repository={membership} onJoined={refresh} />
    <Text accessibilityRole="header">Create a scheme</Text>
    <TextInput accessibilityLabel="Scheme name" placeholder="Scheme name" value={name} onChangeText={setName} maxLength={100} />
    <TextInput accessibilityLabel="Your display name" placeholder="Your display name" value={displayName} onChangeText={setDisplayName} maxLength={80} />
    <TextInput accessibilityLabel="Contribution per round (PKR)" placeholder="Contribution per round (PKR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
    <Button title="Create scheme" disabled={busy} onPress={submit} />
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
