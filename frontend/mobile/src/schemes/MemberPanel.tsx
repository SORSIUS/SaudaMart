import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';
import { InvitationCode } from './InvitationCode';
import { AssistantPanel } from '../assistant/AssistantPanel';
import { assistant } from '../config/assistant';
import type { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import { LedgerPanel } from '../ledger/LedgerPanel';
import { Alert, Text, View } from 'react-native';
import { useMembership } from '@rotating-savings-ledger/core/schemes/useMembership';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';

export function MemberPanel({ repository, ledger, schemeId, userId }: { repository: MembershipRepository; ledger: LedgerRepository; schemeId: string; userId: string }) {
  const { members, invite, revokeInvites, refresh, code, message, busy } = useMembership(repository, schemeId);
  useRefreshOnResume(refresh);
  const owner = members.some(member => member.user_id === userId && member.role === 'owner');
  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>Members</Text>
    {members.map(member => <Text key={member.user_id}>{member.display_name} ({member.role})</Text>)}
    <Button variant="secondary" title="Refresh members" onPress={refresh} />
    {owner &&
      <Button title="Generate invitation" disabled={busy} onPress={invite} />}
    {owner && <Button variant="secondary" title="Revoke unused invitations" disabled={busy} onPress={() => {
      Alert.alert('Revoke unused invitations', 'Revoke all unused invitations for this scheme?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Revoke', style: 'destructive', onPress: () => void revokeInvites() }
      ]);
    }} />}
    {code !== '' && <InvitationCode key={code} code={code} />}
    <Text accessibilityLiveRegion="polite">{message}</Text>
    {assistant && <AssistantPanel client={assistant} schemeId={schemeId} />}
    <LedgerPanel repository={ledger} schemeId={schemeId} userId={userId} owner={owner} members={members} />
  </View>;
}
