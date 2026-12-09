import type { SupabaseClient } from '@supabase/supabase-js';

export const staffRoles = {
  purchaser: 'Purchaser', approver: 'Approver', stock_clerk: 'Stock clerk',
  catalog_manager: 'Catalog manager', fulfillment_clerk: 'Fulfillment clerk',
} as const;
export type StaffRole = keyof typeof staffRoles;
export type Role = StaffRole | 'owner';
export const roleName = (role: Role) => role === 'owner' ? 'Owner' : staffRoles[role];
export const capabilities = { sell: 'Sell on SaudaMart', buy_trade: 'Buy at trade rates' } as const;
export type Capability = keyof typeof capabilities;
export type Branch = { id: string; label: string; dispatch_area: string };
export type Business = { id: string; public_name: string; membership_id: string; roles: Role[]; locations: Branch[];
  capabilities: Partial<Record<Capability, 'pending' | 'rejected' | 'approved' | 'suspended'>> };
export type Profile = { user_id: string; display_name: string; businesses: Business[]; can_review: boolean; can_manage_plans: boolean };
export type Team = { members: { id: string; display_name: string; roles: Role[]; location_ids: string[] }[];
  invites: { id: string; email: string; role: StaffRole; expires_at: string }[] };
export type Review = { id: string; legal_name: string; public_name: string; capability: Capability; submitted_at: string };

export class MarketplaceRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export class MarketplaceApi {
  constructor(private client: SupabaseClient, private userId: string) {}

  async request<T>(path: string, method = 'GET', body?: Record<string, string | number>, signal?: AbortSignal): Promise<T> {
    const { data, error } = await this.client.auth.getSession();
    if (error || data.session?.user.id !== this.userId) throw new Error('Your session has changed. Sign in again.');
    const base = (import.meta.env.VITE_MARKETPLACE_API_URL || '').replace(/\/$/, '');
    let response: Response;
    try {
      response = await fetch(base + '/v1/marketplace' + path, {
        method, cache: 'no-store', redirect: 'error', credentials: 'omit', signal,
        headers: { Authorization: 'Bearer ' + data.session.access_token, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new Error('Could not reach the business service. Check your connection and try again.');
    }
    if (!response.ok) {
      const errors: Record<number, string> = {
        401: 'Your session expired. Sign in again.', 403: 'Your account does not have access to this action.',
        409: 'These details conflict with an existing record. Refresh and check them.',
        422: 'Check the entered details and try again.', 429: 'The service is busy or the workspace has reached its monthly allowance.',
      };
      throw new MarketplaceRequestError(response.status, errors[response.status] || 'The business service is unavailable. Try again shortly.');
    }
    if (response.status === 204) return undefined as T;
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('The business service is unavailable. Check the API connection and retry.');
    }
    return response.json() as Promise<T>;
  }
}
