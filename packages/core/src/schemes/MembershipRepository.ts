import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export class MembershipRepository {
  constructor(private readonly client: SupabaseClient) {}

  async list(schemeId: string) {
    const { data, error } = await this.client.from('scheme_members')
      .select('user_id, display_name, role').eq('scheme_id', schemeId).order('display_name');
    if (error) throw error;
    return data;
  }

  async invite(schemeId: string) {
    const { data, error } = await this.client.rpc('invite_member', { p_scheme: schemeId });
    if (error) throw error;
    return data as string;
  }

  async revokeInvites(schemeId: string) {
    const { error } = await this.client.rpc('revoke_scheme_invites', { p_scheme: schemeId });
    if (error) throw error;
  }

  async join(code: string, displayName: string) {
    const input = z.object({
      code: z.uuid({ error: 'Enter the full invitation code.' }),
      displayName: z.string().min(1, 'Enter your name.').max(80)
    }).parse({ code: code.trim(), displayName: displayName.trim() });
    const { error } = await this.client.rpc('join_scheme', {
      p_code: input.code, p_display_name: input.displayName
    });
    if (error) throw error;
  }
}
