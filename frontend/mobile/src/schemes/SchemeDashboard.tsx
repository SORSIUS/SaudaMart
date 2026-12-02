import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import type { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';
import { MemberPanel } from './MemberPanel';
import { JoinForm } from './JoinForm';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, Text, TextInput, View } from 'react-native';
import { errorMessage } from '@rotating-savings-ledger/core/auth/errorMessage';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';
import type { SchemeRepository } from '@rotating-savings-ledger/core/schemes/SchemeRepository';

export function SchemeDashboard({ repository, membership, ledger, userId, defaultDisplayName, selected, onSelect }: {
  repository: SchemeRepository;
  membership: MembershipRepository;
  ledger: LedgerRepository;
  userId: string;
  defaultDisplayName: string;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const [schemes, setSchemes] = useState<Awaited<ReturnType<SchemeRepository['list']>>>();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [manage, setManage] = useState(false);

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
      onSelect(await repository.create({ name, amount, displayName }));
      setName('');
      setAmount('');
      setDisplayName(defaultDisplayName);
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const selectedScheme = schemes?.find(scheme => scheme.id === selected) ?? schemes?.[0];
  return <View style={{ gap: 16 }}>
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>Your schemes</Text>
      {schemes === undefined && !message && <Text style={ui.quiet}>Loading schemes…</Text>}
      {schemes?.length === 0 && <Text style={ui.quiet}>Create your first savings scheme or join one with a code.</Text>}
      {schemes?.map(scheme => <Pressable key={scheme.id} accessibilityRole="button"
        accessibilityState={{ selected: selectedScheme?.id === scheme.id }} onPress={() => onSelect(scheme.id)}
        style={[ui.schemeOption, selectedScheme?.id === scheme.id && ui.schemeSelected]}>
        <Text style={ui.strong}>{scheme.name}</Text>
        <Text style={ui.quiet}>{formatPKR(scheme.contribution_amount)} per round</Text>
      </Pressable>)}
      <View style={ui.row}>
        <Button variant="secondary" title="Refresh schemes" onPress={refresh} />
        {!!schemes?.length && <Button variant="secondary" title={manage ? 'Hide scheme forms' : 'Create or join'} onPress={() => setManage(!manage)} />}
      </View>
    </View>
    {(manage || schemes?.length === 0) && <>
      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Create a scheme</Text>
        <TextInput style={ui.input} accessibilityLabel="Scheme name" placeholder="Scheme name" value={name} onChangeText={setName} maxLength={100} />
        <TextInput style={ui.input} accessibilityLabel="Your display name" placeholder="Your display name" value={displayName} onChangeText={setDisplayName} maxLength={80} />
        <TextInput style={ui.input} accessibilityLabel="Contribution per round (PKR)" placeholder="Contribution per round (PKR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Button title="Create scheme" disabled={busy} onPress={submit} />
      </View>
      <JoinForm repository={membership} onJoined={refresh} defaultDisplayName={defaultDisplayName} />
    </>}
    {!!message && <Text style={ui.quiet} accessibilityLiveRegion="polite">{message}</Text>}
    {selectedScheme && <>
      <View style={ui.hero}>
        <Text accessibilityRole="header" style={ui.title}>{selectedScheme.name}</Text>
        <Text style={ui.subtitle}>Contribution per round</Text>
        <Text style={ui.amount}>{formatPKR(selectedScheme.contribution_amount)}</Text>
      </View>
      <MemberPanel key={selectedScheme.id} repository={membership} ledger={ledger} schemeId={selectedScheme.id} userId={userId} />
    </>}
  </View>;
}
