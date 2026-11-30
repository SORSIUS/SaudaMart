import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const RequestBody = z.object({
  scheme_id: z.uuid(),
  question: z.string().trim().min(1, 'Enter a question.').max(500)
});

export class AssistantClient {
  private readonly endpoint: string;

  constructor(private readonly client: SupabaseClient, baseUrl: string) {
    this.endpoint = baseUrl.replace(/\/+$/, '') + '/v1/assistant';
  }

  async ask(schemeId: string, question: string) {
    const payload = RequestBody.parse({ scheme_id: schemeId, question });
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Sign in to ask Rotating-Savings-Ledger.');
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(typeof result?.detail === 'string' ? result.detail : 'The assistant is temporarily unavailable.');
    }
    return z.object({ answer: z.string().min(1) }).parse(result).answer;
  }
}
