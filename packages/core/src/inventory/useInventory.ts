import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../auth/errorMessage.ts';
import type { InventoryRepository, StockItem } from './InventoryRepository.ts';

export function useInventory(repository: InventoryRepository, userId: string) {
  const [items, setItems] = useState<StockItem[]>();
  const [readError, setReadError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const latestRead = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRead.current;
    try {
      const records = await repository.list(userId);
      if (request === latestRead.current) {
        setItems(records);
        setReadError('');
      }
    } catch (error) {
      if (request === latestRead.current) setReadError(errorMessage(error));
    }
  }, [repository, userId]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function save(action: () => Promise<void>) {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setMessage('');
    try {
      await action();
      return true;
    } catch (error) {
      setMessage(errorMessage(error));
      return false;
    } finally {
      await refresh();
      writing.current = false;
      setBusy(false);
    }
  }
  return { items, message: message || readError, busy, refresh, save };
}
