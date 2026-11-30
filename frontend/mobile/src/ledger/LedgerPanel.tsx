import { useState } from 'react';
import { Alert, Button, Text, TextInput, View } from 'react-native';
import { useLedger } from '@rotating-savings-ledger/core/ledger/useLedger';
import type { LedgerPanelProps } from '@rotating-savings-ledger/core/ledger/LedgerPanelProps';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function LedgerPanel({ repository, schemeId, owner, members }: LedgerPanelProps) {
  const { rounds, message, busy, refresh, save } = useLedger(repository, schemeId);
  const [date, setDate] = useState('');

  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header">Rounds and payments</Text>
    <Button title="Refresh ledger" disabled={busy} onPress={refresh} />
    {owner && <>
      <TextInput accessibilityLabel="Due date" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} />
      <Button title="Open round" disabled={busy} onPress={async () => {
        if (await save(() => repository.open(schemeId, date))) setDate('');
      }} />
    </>}
    {rounds.map(round => {
      const payout = Array.isArray(round.payouts) ? round.payouts[0] : round.payouts;
      const funded = round.payments.length > 0 && round.payments.length === round.round_members.length;
      return <View key={round.round_no} style={{ gap: 8 }}>
        <Text accessibilityRole="header">Round {round.round_no} · {round.due_date}</Text>
        <Text>{round.payments.length}/{round.round_members.length} paid · {formatPKR(round.contribution_amount)} each</Text>
        {payout && <Text>Paid out {formatPKR(payout.amount)} to {members.find(member => member.user_id === payout.recipient_id)?.display_name ?? 'member'}</Text>}
        {round.round_members.map(({ member_id }) => {
          const name = members.find(member => member.user_id === member_id)?.display_name ?? 'Member';
          const paid = round.payments.some(payment => payment.member_id === member_id);
          return <View key={member_id}>
            <Text>{name} · {paid ? 'Paid' : 'Due'}</Text>
            {owner && !paid && <Button title="Record contribution" disabled={busy} onPress={() => save(() => repository.pay(schemeId, round.round_no, member_id))} />}
            {owner && funded && !payout && <Button title={`Record payout to ${name}`} disabled={busy} onPress={() => {
              Alert.alert('Record payout', `Record the payout to ${name}?`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Record payout', onPress: () => void save(() => repository.payout(schemeId, round.round_no, member_id)) }
              ]);
            }} />}
          </View>;
        })}
      </View>;
    })}
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
