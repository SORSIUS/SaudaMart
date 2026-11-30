import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export class LedgerRepository {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async list(schemeId: string) {
    const { data, error } = await this.client.from('rounds')
      .select('round_no, due_date, contribution_amount, round_members(member_id), payments(entry_id,member_id,amount,recorded_at,recorded_by), payouts(recipient_id,amount,recorded_at,recorded_by), contribution_corrections(id,member_id,amount,recorded_at,recorded_by,corrected_at,corrected_by)')
      .eq('scheme_id', schemeId).order('round_no', { ascending: false });
    if (error) throw error;
    return data;
  }

  async open(schemeId: string, dueDate: string) {
    const date = z.iso.date({ error: 'Enter a date in YYYY-MM-DD format.' }).parse(dueDate.trim());
    const { error } = await this.client.rpc('open_round', { p_scheme: schemeId, p_due: date });
    if (error) throw error;
  }

  async pay(schemeId: string, roundNo: number, memberId: string) {
    const { error } = await this.client.rpc('record_payment', {
      p_scheme: schemeId, p_round: roundNo, p_member: memberId
    });
    if (error) throw error;
  }

  async correctContribution(schemeId: string, roundNo: number, memberId: string, entryId: string) {
    const { error } = await this.client.rpc('correct_contribution', {
      p_scheme: schemeId, p_round: roundNo, p_member: memberId, p_entry: entryId
    });
    if (error) throw error;
  }

  async payout(schemeId: string, roundNo: number, memberId: string) {
    const { error } = await this.client.rpc('record_payout', {
      p_scheme: schemeId, p_round: roundNo, p_recipient: memberId
    });
    if (error) throw error;
  }
}
