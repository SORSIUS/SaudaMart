import type { SupabaseClient } from '@supabase/supabase-js';
import { Credentials, Registration } from './Credentials.ts';

export class AccountService {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async authenticate(mode: 'signIn' | 'signUp', email: string, password: string) {
    const input = (mode === 'signUp' ? Registration : Credentials).parse({
      email: email.trim(), password
    });
    const result = mode === 'signUp'
      ? await this.client.auth.signUp(input)
      : await this.client.auth.signInWithPassword(input);
    if (result.error) throw result.error;
    return result.data.session;
  }

  async signOut() {
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }
}
