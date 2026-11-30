import { useEffect } from 'react';

export function useRefreshOnResume(refresh: () => Promise<void>) {
  useEffect(() => {
    const resume = () => void refresh();
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    return () => {
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
    };
  }, [refresh]);
}
