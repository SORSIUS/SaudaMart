import { useState } from 'react';
import { capabilities, roleName, staffRoles, type Business, type MarketplaceApi, type Review, type Team } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';

export function TeamPanel({ api, business }: { api: MarketplaceApi; business: Business }) {
  const path = '/businesses/' + business.id;
  const { value: team, error, refresh } = useResource<Team>(api, path + '/team');
  const [invitation, setInvitation] = useState<{ id: string; code: string; email: string }>();
  if (!team) return <LoadState error={error} retry={refresh} />;
  return <div className="team">
    <h4>Active staff</h4>
    <ul className="staff-list">{team.members.map(member => <li key={member.id}>
      <strong>{member.display_name}</strong><p>{member.roles.map(roleName).join(' · ')}</p>
      {!member.roles.includes('owner') && <>
        <p>Branches · {business.locations.filter(l => member.location_ids.includes(l.id)).map(l => l.label).join(', ') || 'None assigned'}</p>
        {business.locations.some(l => !member.location_ids.includes(l.id)) && <ActionForm secondary label="Grant branch access" submit={async data => {
          await api.request(path + '/members/' + member.id + '/locations/' + field(data, 'location'), 'PUT'); await refresh(); return 'Branch assigned.';
        }}><label>Branch for {member.display_name}<select name="location" required defaultValue=""><option disabled value="">Select a branch</option>
          {business.locations.filter(l => !member.location_ids.includes(l.id)).map(l => <option value={l.id} key={l.id}>{l.label}</option>)}
        </select></label></ActionForm>}
        <details><summary>Remove {member.display_name}</summary><p>This ends their access to {business.public_name} and its branches.</p>
          <ActionForm secondary label="Confirm removal" submit={async () => {
            await api.request(path + '/members/' + member.id, 'DELETE'); await refresh(); return 'Access removed.';
          }} /></details>
      </>}
    </li>)}</ul>
    <h4>Invite a colleague</h4><ActionForm label="Generate invitation" submit={async data => {
      const email = field(data, 'email');
      const result = await api.request<{ code: string; id: string }>(path + '/invites', 'POST', { email, role: field(data, 'role') });
      setInvitation({ ...result, email }); await refresh(); return 'Share the code privately with the invited colleague.';
    }}><label>Staff email<input type="email" name="email" maxLength={254} required /></label>
      <label>Staff role<select name="role" defaultValue="" required><option value="" disabled>Select a role</option>
        {Object.entries(staffRoles).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label></ActionForm>
    {invitation && team.invites.some(i => i.id === invitation.id) && <p className="invite-code">Invitation for {invitation.email}<br /><code>{invitation.code}</code></p>}
    <h4>Pending invitations</h4>
    {!team.invites.length ? <p>No invitations outstanding.</p> : <ul className="staff-list">{team.invites.map(inv => <li key={inv.id}>
      <strong>{inv.email}</strong><p>{roleName(inv.role)} · Expires {new Date(inv.expires_at).toLocaleDateString()}</p>
      <ActionForm label="Revoke invitation" secondary submit={async () => {
        await api.request(path + '/invites/' + inv.id, 'DELETE'); await refresh(); return 'Invitation revoked.';
      }} /></li>)}</ul>}
  </div>;
}

export function ReviewPanel({ api }: { api: MarketplaceApi }) {
  const { value: cases, error, refresh } = useResource<Review[]>(api, '/review/verifications');
  if (!cases) return <LoadState error={error} retry={refresh} />;
  return cases.length ? <ul className="staff-list">{cases.map(item => <li key={item.id}><h3>{item.public_name}</h3>
    <p>{item.legal_name} · {capabilities[item.capability]} · Submitted {new Date(item.submitted_at).toLocaleDateString()}</p>
    <ActionForm label="Record decision" submit={async data => {
      await api.request('/review/verifications/' + item.id, 'PUT', { decision: field(data, 'decision'), reason: field(data, 'reason') });
      await refresh(); return 'Decision recorded.';
    }}><label>Decision<select name="decision" required defaultValue=""><option value="" disabled>Select decision</option>
      <option value="approved">Approve</option><option value="rejected">Reject</option></select></label>
      <label>Private reason<textarea name="reason" maxLength={1000} required /></label></ActionForm></li>)}</ul>
    : <p>No assigned cases awaiting a decision.</p>;
}
