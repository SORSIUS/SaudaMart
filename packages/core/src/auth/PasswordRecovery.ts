import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { Registration } from './Credentials.ts';

export class PasswordRecovery {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async send(email: string) {
    const address = Registration.shape.email.parse(email.trim());
    const { error } = await this.client.auth.resetPasswordForEmail(address);
    if (error) throw error;
  }

  async reset(email: string, token: string, password: string) {
    const input = Registration.parse({ email: email.trim(), password });
    const code = z.string().trim().regex(/^\d{6,10}$/, 'Enter the code from your email.').parse(token);
    const { error: verifyError } = await this.client.auth.verifyOtp({
      type: 'recovery', email: input.email, token: code
    });
    if (verifyError) throw verifyError;
    try {
      const { error } = await this.client.auth.updateUser({ password: input.password });
      if (error) throw new Error(`${error.message} Request a fresh code to try again.`);
    } finally {
      await this.client.auth.signOut({ scope: 'local' });
    }
  }
}
