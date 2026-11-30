import { useEffect } from 'react';
import { AppState } from 'react-native';

export function useRefreshOnResume(refresh: () => Promise<void>) {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
}
