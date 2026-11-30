import { ui } from '../ui/theme';
import { Text, View } from 'react-native';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function PersonalDues({ rounds }: {
  rounds: readonly { round_no: number; due_date: string; contribution_amount: number }[];
}) {
  const outstanding = rounds.reduce((sum, round) => sum + Math.round(round.contribution_amount * 100), 0);
  return <View style={ui.dues}>
    <Text accessibilityRole="header" style={ui.heading}>Your outstanding contributions</Text>
    <Text style={ui.strong}>{formatPKR(outstanding / 100)}</Text>
    {rounds.length === 0 ? <Text>You’re up to date.</Text> : rounds.map(round =>
      <Text key={round.round_no}>
        Round {round.round_no} · {formatPKR(round.contribution_amount)} · Due {round.due_date}
      </Text>
    )}
  </View>;
}
