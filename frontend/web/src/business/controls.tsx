import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessage } from '@saudamart/core/auth/errorMessage';
import type { MarketplaceApi } from './api';

export function useResource<T>(api: MarketplaceApi, path: string) {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    try {
      const data = await api.request<T>(path, 'GET', undefined, request.signal);
      if (!request.signal.aborted) { setValue(data); setError(''); }
    } catch (e) {
      if (!request.signal.aborted) { setError(errorMessage(e)); setValue(undefined); }
    }
  }, [api, path]);
  useEffect(() => {
    void refresh();
    const resume = () => void refresh();
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    return () => {
      active.current?.abort();
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
    };
  }, [refresh]);
  const replace = (update: (current: T | undefined) => T | undefined) => {
    active.current?.abort();
    setValue(update);
    setError('');
  };
  return { value, error, refresh, replace };
}

export function LoadState({ error, retry }: { error: string; retry: () => void }) {
  return error ? <div><p role="alert">{error}</p><button className="secondary" type="button" onClick={retry}>Retry</button></div>
    : <p role="status">Loading…</p>;
}

export function ActionForm({ submit, label, children, secondary = false, preserve = false }: {
  submit: (data: FormData) => Promise<string>; label: string; children?: ReactNode; secondary?: boolean; preserve?: boolean;
}) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  return <form className="business-form" onSubmit={async event => {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    lock.current = true; setBusy(true); setFeedback(''); setFailed(false);
    try { const message = await submit(data); if (!preserve) form.reset(); setFeedback(message); }
    catch (e) { setFailed(true); setFeedback(errorMessage(e)); }
    finally { lock.current = false; setBusy(false); }
  }}>
    <fieldset disabled={busy}>{children}<button className={secondary ? 'secondary' : undefined}>{busy ? 'Working…' : label}</button></fieldset>
    {failed ? <p role="alert">{feedback}</p> : <p role="status">{feedback}</p>}
  </form>;
}
export const field = (data: FormData, name: string) => String(data.get(name) ?? '').trim();
