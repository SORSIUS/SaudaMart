import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';
import { InvitationCode } from './InvitationCode';
import { AssistantPanel } from '../assistant/AssistantPanel';
import { assistant } from '../config/assistant';
import type { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import { LedgerPanel } from '../ledger/LedgerPanel';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useMembership } from '@rotating-savings-ledger/core/schemes/useMembership';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';

export function MemberPanel({ repository, ledger, schemeId, userId }: { repository: MembershipRepository; ledger: LedgerRepository; schemeId: string; userId: string }) {
  const { members, invite, revokeInvites, refresh, code, message, busy } = useMembership(repository, schemeId);
  useRefreshOnResume(refresh);
  const [section, setSection] = useState<'Ledger' | 'Members' | 'Assistant'>('Ledger');
  const owner = members.some(member => member.user_id === userId && member.role === 'owner');
  const tabs = assistant ? ['Ledger', 'Members', 'Assistant'] as const : ['Ledger', 'Members'] as const;
  return <View style={{ gap: 14 }}>
    <View style={ui.row} accessibilityRole="tablist">
      {tabs.map(tab => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: section === tab }}
        onPress={() => setSection(tab)} style={[ui.segment, section === tab && ui.schemeSelected]}>
        <Text style={ui.strong}>{tab}</Text>
      </Pressable>)}
    </View>
    <View style={section === 'Ledger' ? undefined : ui.hidden}>
      <LedgerPanel repository={ledger} schemeId={schemeId} userId={userId} owner={owner} members={members} />
    </View>
    {section === 'Members' && <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>Members</Text>
    {members.map(member => <Text key={member.user_id} style={ui.body}>{member.display_name} ({member.role})</Text>)}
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
    {!!message && <Text style={ui.quiet} accessibilityLiveRegion="polite">{message}</Text>}
    </View>}
    {assistant && <View style={section === 'Assistant' ? undefined : ui.hidden}>
      <AssistantPanel client={assistant} schemeId={schemeId} />
    </View>}
  </View>;
}
