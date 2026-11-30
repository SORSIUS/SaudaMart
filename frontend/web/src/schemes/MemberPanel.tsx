import { useRefreshOnResume } from '../lifecycle/useRefreshOnResume';
import { InvitationCode } from './InvitationCode';
import { AssistantPanel } from '../assistant/AssistantPanel';
import { assistant } from '../config/assistant';
import type { LedgerRepository } from '@rotating-savings-ledger/core/ledger/LedgerRepository';
import { LedgerPanel } from '../ledger/LedgerPanel';
import { useMembership } from '@rotating-savings-ledger/core/schemes/useMembership';
import type { MembershipRepository } from '@rotating-savings-ledger/core/schemes/MembershipRepository';

export function MemberPanel({ repository, ledger, schemeId, userId }: { repository: MembershipRepository; ledger: LedgerRepository; schemeId: string; userId: string }) {
  const { members, invite, revokeInvites, refresh, code, message, busy } = useMembership(repository, schemeId);
  useRefreshOnResume(refresh);
  const owner = members.some(member => member.user_id === userId && member.role === 'owner');
  return <div className="scheme-panels">
    <section className="panel member-panel">
    <h3>Members</h3>
    <ul className="member-list">{members.map(member => <li key={member.user_id}>{member.display_name} ({member.role})</li>)}</ul>
    <div className="button-row">
    <button className="secondary" onClick={refresh}>Refresh members</button>
    {owner &&
      <button disabled={busy} onClick={invite}>Generate invitation</button>}
    {owner && <button className="secondary" disabled={busy} onClick={() => {
      if (window.confirm('Revoke all unused invitations for this scheme?')) void revokeInvites();
    }}>Revoke unused invitations</button>}
    </div>
    {code !== '' && <InvitationCode key={code} code={code} />}
    <p role="status">{message}</p>
    </section>
    <LedgerPanel repository={ledger} schemeId={schemeId} userId={userId} owner={owner} members={members} />
    {assistant && <section className="panel"><AssistantPanel client={assistant} schemeId={schemeId} /></section>}
  </div>;
}
