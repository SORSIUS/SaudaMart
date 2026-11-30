import { ui } from '../ui/theme';
import { Text, View } from 'react-native';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function PersonalDues({ rounds }: {
  rounds: readonly { round_no: number; due_date: string; contribution_amount: number }[];
}) {
  return <View style={ui.dues}>
    <Text accessibilityRole="header" style={ui.heading}>Your outstanding contributions</Text>
    {rounds.length === 0 ? <Text>You’re up to date.</Text> : rounds.map(round =>
      <Text key={round.round_no}>
        Round {round.round_no} · {formatPKR(round.contribution_amount)} · Due {round.due_date}
      </Text>
    )}
  </View>;
}
