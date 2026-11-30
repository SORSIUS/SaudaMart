import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { SchemeInput } from './SchemeInput.ts';

export class SchemeRepository {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async list() {
    const { data, error } = await this.client.from('schemes')
      .select('id, name, currency, contribution_amount').order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }

  async create(input: z.input<typeof SchemeInput>) {
    const { name, amount, displayName } = SchemeInput.parse(input);
    const { data, error } = await this.client.rpc('create_scheme', {
      p_name: name, p_amount: amount, p_display_name: displayName
    });
    if (error) throw error;
    return data as string;
  }
}
