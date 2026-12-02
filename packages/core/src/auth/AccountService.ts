import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { Credentials, SignUpDetails } from './Credentials.ts';

export class AccountService {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async signUp(input: z.input<typeof SignUpDetails>) {
    const { email, password, displayName } = SignUpDetails.parse(input);
    const { data, error } = await this.client.auth.signUp({
      email, password, options: { data: { display_name: displayName } }
    });
    if (error) throw error;
    return data.session;
  }

  async signIn(email: string, password: string) {
    const { data, error } = await this.client.auth.signInWithPassword(
      Credentials.parse({ email, password })
    );
    if (error) throw error;
    return data.session;
  }

  async signOut() {
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }
}
