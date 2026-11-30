import { useMembership } from '@hisaab/core/schemes/useMembership';
import type { MembershipRepository } from '@hisaab/core/schemes/MembershipRepository';

export function MemberPanel({ repository, schemeId, userId }: { repository: MembershipRepository; schemeId: string; userId: string }) {
  const { members, invite, refresh, code, message, busy } = useMembership(repository, schemeId);
  return <section>
    <h3>Members</h3>
    <ul>{members.map(member => <li key={member.user_id}>{member.display_name} ({member.role})</li>)}</ul>
    <button className="secondary" onClick={refresh}>Refresh members</button>{' '}
    {members.some(member => member.user_id === userId && member.role === 'owner') &&
      <button disabled={busy} onClick={invite}>Generate invitation</button>}
    {code && <p>Share this single-use code within 24 hours <code>{code}</code></p>}
    <p role="status">{message}</p>
  </section>;
}
