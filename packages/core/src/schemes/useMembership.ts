import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../auth/errorMessage.ts';
import type { MembershipRepository } from './MembershipRepository.ts';

export function useMembership(repository: MembershipRepository, schemeId: string) {
  const [members, setMembers] = useState<Awaited<ReturnType<MembershipRepository['list']>>>([]);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState('');
  const latestRead = useRef(0);
  const refresh = useCallback(async () => {
    const requestId = ++latestRead.current;
    try {
      const records = await repository.list(schemeId);
      if (requestId === latestRead.current) {
        setMembers(records);
        setReadError('');
      }
    } catch (error) {
      if (requestId === latestRead.current) setReadError(errorMessage(error));
    }
  }, [repository, schemeId]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function invite() {
    setBusy(true);
    setMessage('');
    try {
      setCode(await repository.invite(schemeId));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvites() {
    setBusy(true);
    setMessage('');
    try {
      await repository.revokeInvites(schemeId);
      setCode('');
      setMessage('Unused invitations revoked.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { members, invite, revokeInvites, refresh, code, message: message || readError, busy };
}
