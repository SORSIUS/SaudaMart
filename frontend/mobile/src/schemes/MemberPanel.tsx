import { Button, Text, View } from 'react-native';
import { useMembership } from '@hisaab/core/schemes/useMembership';
import type { MembershipRepository } from '@hisaab/core/schemes/MembershipRepository';

export function MemberPanel({ repository, schemeId, userId }: { repository: MembershipRepository; schemeId: string; userId: string }) {
  const { members, invite, refresh, code, message, busy } = useMembership(repository, schemeId);
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header">Members</Text>
    {members.map(member => <Text key={member.user_id}>{member.display_name} ({member.role})</Text>)}
    <Button title="Refresh members" onPress={refresh} />
    {members.some(member => member.user_id === userId && member.role === 'owner') &&
      <Button title="Generate invitation" disabled={busy} onPress={invite} />}
    {code && <Text selectable>Share this single-use code within 24 hours {code}</Text>}
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
