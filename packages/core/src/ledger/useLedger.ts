import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../auth/errorMessage.ts';
import type { LedgerRepository } from './LedgerRepository.ts';

export function useLedger(repository: LedgerRepository, schemeId: string) {
  const [rounds, setRounds] = useState<Awaited<ReturnType<LedgerRepository['list']>>>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setMessage('');
    try {
      setRounds(await repository.list(schemeId));
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [repository, schemeId]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function save(action: () => Promise<void>) {
    setMessage('');
    setBusy(true);
    try {
      await action();
      await refresh();
      return true;
    } catch (error) {
      setMessage(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { rounds, message, busy, refresh, save };
}
