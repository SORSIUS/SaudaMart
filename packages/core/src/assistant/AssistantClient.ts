import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const RequestBody = z.object({
  scheme_id: z.uuid(),
  question: z.string().trim().min(1, 'Enter a question.').max(500),
  review_latest: z.literal(true).optional()
});

const Result = z.object({
  answer: z.string().min(1),
  review: z.union([
    z.object({ status: z.enum(['no_rounds', 'outside_window']), round_no: z.number().nullable() }),
    z.object({
      status: z.enum(['collecting', 'ready', 'paid']),
      round_no: z.number(),
      paid: z.number(),
      participants: z.number(),
      collected: z.string(),
      outstanding: z.string()
    })
  ]).optional(),
  sources: z.array(z.object({ id: z.string(), title: z.string(), excerpt: z.string() })).default([])
});

export type AssistantResult = z.infer<typeof Result>;

export const reviewStatusLabel = {
  collecting: 'Collecting contributions',
  ready: 'Ready for payout',
  paid: 'Paid out'
} as const;

export class AssistantClient {
  private readonly endpoint: string;

  constructor(private readonly client: SupabaseClient, baseUrl: string) {
    this.endpoint = baseUrl.replace(/\/+$/, '') + '/v1/assistant';
  }

  async ask(schemeId: string, question: string, reviewLatest = false) {
    const payload = RequestBody.parse({ scheme_id: schemeId, question, review_latest: reviewLatest || undefined });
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
    return Result.parse(result);
  }
}
