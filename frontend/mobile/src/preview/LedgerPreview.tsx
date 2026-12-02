import { Text, View } from 'react-native';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';
import { LedgerPanel } from '../ledger/LedgerPanel';
import { ui } from '../ui/theme';

const member = { user_id: 'sample-member', display_name: 'Amina' };
const organizer = { user_id: 'sample-organizer', display_name: 'Bilal' };
const members = [member, organizer];
const contribution = 1500.25;
const previousEntry = { recorded_at: '2026-11-25T12:00:00Z', recorded_by: organizer.user_id };
const roundMembers = members.map(({ user_id }) => ({ member_id: user_id }));

const previewLedger = {
  async list() {
    return [
      {
        round_no: 2,
        due_date: '2026-12-05',
        contribution_amount: contribution,
        round_members: roundMembers,
        payments: [{
          entry_id: 'sample-payment-2',
          member_id: organizer.user_id,
          amount: contribution,
          recorded_at: '2026-11-29T10:00:00Z',
          recorded_by: organizer.user_id
        }],
        payouts: [],
        contribution_corrections: []
      },
      {
        round_no: 1,
        due_date: '2026-11-25',
        contribution_amount: contribution,
        round_members: roundMembers,
        payments: members.map(({ user_id }) => ({
          entry_id: `sample-payment-1-${user_id}`, member_id: user_id, amount: contribution, ...previousEntry
        })),
        payouts: [{ recipient_id: organizer.user_id, amount: contribution * members.length, ...previousEntry }],
        contribution_corrections: []
      }
    ];
  }
};

export function LedgerPreview() {
  return <>
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>Maple Committee</Text>
      <Text style={ui.strong}>{formatPKR(contribution)} per round</Text>
      <Text style={ui.quiet}>Mobile preview with read-only sample data.</Text>
    </View>
    <LedgerPanel repository={previewLedger} schemeId="sample" userId={member.user_id} owner={false} members={members} />
  </>;
}
