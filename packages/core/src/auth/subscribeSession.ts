import type { Session, SupabaseClient } from '@supabase/supabase-js';

export function subscribeSession(client: SupabaseClient, onChange: (session: Session | null) => void) {
  const { data } = client.auth.onAuthStateChange((_event, session) => onChange(session));
  return () => data.subscription.unsubscribe();
}
