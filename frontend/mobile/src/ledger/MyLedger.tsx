import { ui } from '../ui/theme';
import { useState } from 'react';
import { Button } from '../ui/Button';
import { Text, View } from 'react-native';
import type { getPersonalLedger } from '@rotating-savings-ledger/core/ledger/getPersonalLedger';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export function MyLedger({ ledger }: { ledger: ReturnType<typeof getPersonalLedger> }) {
  const [showHistory, setShowHistory] = useState(false);
  const totals = [
    ['Contributed', ledger.contributed],
    ['Still due', ledger.outstanding],
    ['Payouts received', ledger.received]
  ] as const;

  return <View style={ui.myLedger}>
    <Text accessibilityRole="header" style={ui.heading}>My Ledger</Text>
    <View style={ui.row}>
      {totals.map(([label, amount]) => <View key={label} style={ui.myLedgerTotal}>
        <Text style={ui.quiet}>{label}</Text>
        <Text style={ui.strong}>{formatPKR(amount)}</Text>
      </View>)}
    </View>
    <Text accessibilityRole="header" style={ui.strong}>Your outstanding contributions</Text>
    {ledger.dueRounds.length === 0 ? <Text style={ui.body}>You’re up to date.</Text> : ledger.dueRounds.map(round =>
      <Text key={round.round_no} style={ui.body}>
        Round {round.round_no} · {formatPKR(round.contribution_amount)} · Due {round.due_date}
      </Text>
    )}
    {ledger.history.length > 0 && <Button variant="secondary"
      title={showHistory ? 'Hide payment history' : 'Show payment history'} onPress={() => setShowHistory(!showHistory)} />}
    {showHistory && ledger.history.map(entry => <Text key={`${entry.roundNo}-${entry.kind}`} style={ui.body}>
      {entry.kind} · Round {entry.roundNo} · {formatPKR(entry.amount)} · {date.format(new Date(entry.recordedAt))}
    </Text>)}
  </View>;
}
