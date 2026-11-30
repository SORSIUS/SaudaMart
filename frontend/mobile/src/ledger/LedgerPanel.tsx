import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import { getOutstandingRounds } from '@rotating-savings-ledger/core/ledger/getOutstandingRounds';
import { PersonalDues } from './PersonalDues';
import { formatEntryAttribution } from '@rotating-savings-ledger/core/ledger/formatEntryAttribution';
import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';
import { getRoundStatus } from '@rotating-savings-ledger/core/ledger/getRoundStatus';
import { useState } from 'react';
import { Alert, Switch, Text, TextInput, View } from 'react-native';
import { useLedger } from '@rotating-savings-ledger/core/ledger/useLedger';
import type { LedgerPanelProps } from '@rotating-savings-ledger/core/ledger/LedgerPanelProps';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function LedgerPanel({ repository, schemeId, userId, owner, members }: LedgerPanelProps) {
  const { rounds, loaded, message, busy, refresh, save } = useLedger(repository, schemeId);
  useRefreshOnResume(refresh);
  const [date, setDate] = useState('');
  const [showPaid, setShowPaid] = useState(true);
  const visibleRounds = showPaid ? rounds : rounds.filter(round => getRoundStatus(round) !== 'Paid out');

  return <View style={{ gap: 14 }}>
    <Text accessibilityRole="header" style={ui.heading}>Rounds and payments</Text>
    <Button variant="secondary" title="Refresh ledger" disabled={busy} onPress={refresh} />
    {loaded && <PersonalDues rounds={getOutstandingRounds(rounds, userId)} />}
    {owner && <>
      <TextInput style={ui.input} accessibilityLabel="Due date" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} />
      <Button title="Open round" disabled={busy} onPress={async () => {
        if (await save(() => repository.open(schemeId, date))) setDate('');
      }} />
    </>}
    {rounds.length > 0 && <View style={ui.row}>
      <Text style={ui.body}>Show paid-out rounds</Text>
      <Switch accessibilityLabel="Show paid-out rounds" value={showPaid} onValueChange={setShowPaid} />
    </View>}
    {loaded && rounds.length === 0 && <Text style={ui.quiet}>No rounds yet. {owner ? 'Open the first round when the members are ready.' : 'Rounds appear here when the owner opens them.'}</Text>}
    {rounds.length > 0 && visibleRounds.length === 0 && <Text>All rounds have paid out.</Text>}
    {visibleRounds.map(round => {
      const payout = Array.isArray(round.payouts) ? round.payouts[0] : round.payouts;
      const status = getRoundStatus(round);
      const progress = Math.min(100, round.payments.length * 100 / Math.max(1, round.round_members.length));
      return <View key={round.round_no} style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Round {round.round_no} · {round.due_date}</Text>
        <Text style={ui.strong}>{status}</Text>
        <Text style={ui.quiet}>{round.payments.length}/{round.round_members.length} paid · {formatPKR(round.contribution_amount)} each</Text>
        <View style={ui.progressTrack} accessible accessibilityRole="progressbar" accessibilityLabel="Contributions recorded"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress) }}>
          <View style={[ui.progressFill, { width: `${progress}%` }]} />
        </View>
        {payout && <Text>Paid out {formatPKR(payout.amount)} to {members.find(member => member.user_id === payout.recipient_id)?.display_name ?? 'member'}</Text>}
        {payout && <Text>{formatEntryAttribution(payout, members)}</Text>}
        {round.round_members.map(({ member_id }) => {
          const name = members.find(member => member.user_id === member_id)?.display_name ?? 'Member';
          const payment = round.payments.find(payment => payment.member_id === member_id);
          return <View key={member_id} style={ui.ledgerRow}>
            <Text>{name} · {payment ? 'Paid' : 'Due'}</Text>
            {payment && <Text>{formatEntryAttribution(payment, members)}</Text>}
            {owner && payment && !payout && <Button variant="secondary" title="Undo contribution" disabled={busy} onPress={() => {
              Alert.alert('Undo contribution', `Undo the recorded contribution for ${name}?`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Undo', style: 'destructive', onPress: () => void save(() => repository.correctContribution(schemeId, round.round_no, member_id, payment.entry_id)) }
              ]);
            }} />}
            {owner && !payment && <Button title="Record contribution" disabled={busy} onPress={() => save(() => repository.pay(schemeId, round.round_no, member_id))} />}
            {owner && status === 'Ready for payout' && <Button title={`Record payout to ${name}`} disabled={busy} onPress={() => {
              Alert.alert('Record payout', `Record the payout to ${name}?`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Record payout', onPress: () => void save(() => repository.payout(schemeId, round.round_no, member_id)) }
              ]);
            }} />}
          </View>;
        })}
        {round.contribution_corrections.map(correction => <Text key={correction.id}>
          Undid {formatPKR(correction.amount)} for {members.find(member => member.user_id === correction.member_id)?.display_name ?? 'member'} · {formatEntryAttribution({
            recorded_by: correction.corrected_by, recorded_at: correction.corrected_at
          }, members, 'Corrected')}
        </Text>)}
      </View>;
    })}
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
