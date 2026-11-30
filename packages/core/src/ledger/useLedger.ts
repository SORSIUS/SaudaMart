import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../auth/errorMessage.ts';
import type { LedgerRepository } from './LedgerRepository.ts';

export function useLedger(repository: LedgerRepository, schemeId: string) {
  const [rounds, setRounds] = useState<Awaited<ReturnType<LedgerRepository['list']>>>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [readError, setReadError] = useState('');
  const latestRead = useRef(0);
  const refresh = useCallback(async () => {
    const requestId = ++latestRead.current;
    try {
      const records = await repository.list(schemeId);
      if (requestId === latestRead.current) {
        setRounds(records);
        setReadError('');
      }
    } catch (error) {
      if (requestId === latestRead.current) setReadError(errorMessage(error));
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

  return { rounds, message: message || readError, busy, refresh, save };
}
