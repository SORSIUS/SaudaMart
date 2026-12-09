import { MarketplaceRequestError, type MarketplaceApi } from './api';
import { ActionForm, field } from './controls';

type Source = 'operator' | 'promotion';
type SubscriptionEvent = {
  id: number; kind: 'existing_grant' | 'activated' | 'extended' | 'cancellation_requested';
  source: Source; recorded_at: string; starts_at: string | null; ends_at: string;
};

export type ResearchSubscription = {
  status: 'active' | 'expired' | 'free';
  source: Source | null;
  starts_at: string | null;
  ends_at: string | null;
  remaining_days: number;
  renewal: 'none' | 'cancelled';
  history: SubscriptionEvent[];
};

const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });
const eventLabels: Record<SubscriptionEvent['kind'], string> = {
  existing_grant: 'Existing Pro access', activated: 'Pro activated', extended: 'Pro extended',
  cancellation_requested: 'End at expiry requested',
};

export function SubscriptionPanel({ api, path, value, owner, refresh }: {
  api: MarketplaceApi; path: string; value: ResearchSubscription; owner: boolean; refresh: () => Promise<void>;
}) {
  const active = value.status === 'active';
  return <details>
    <summary>Manage subscription</summary>
    <p><strong>{active ? 'Pro active' : 'Free plan'}</strong>
      {value.source === 'promotion' && ' · Promotional activation'}
      {value.source === 'operator' && ' · Operator grant'}
    </p>
    {value.starts_at && <p>Started {date(value.starts_at)}.</p>}
    {value.ends_at && <p>{active ? 'Ends' : 'Ended'} {date(value.ends_at)}.
      {active && ' ' + value.remaining_days + (value.remaining_days === 1 ? ' day remaining.' : ' days remaining.')}
    </p>}
    {active && <p>{value.renewal === 'cancelled' ? 'Ends at expiry. Pro stays active until then.' : 'Automatic renewal is off.'} No payment is scheduled.</p>}

    {owner && !active && <ActionForm label="Redeem promotional code" submit={async data => {
      try {
        await api.request(path + '/subscription/redeem', 'POST', { code: field(data, 'code') });
      } catch (error) {
        if (error instanceof MarketplaceRequestError) {
          if (error.status === 422) throw new Error('That promotional code is invalid, expired, or disabled.');
          if (error.status === 409) throw new Error('This promotion has already been used or the workspace already has Pro.');
          if (error.status === 429) throw new Error('Too many attempts. Try again in 15 minutes.');
        }
        throw error;
      }
      await refresh();
      return 'Pro activated.';
    }}>
      <label>Promotional code<input name="code" maxLength={64} autoComplete="off" required /></label>
      <p>Activate the launch promotion with no card or payment. Each owner and workspace can use it once.</p>
    </ActionForm>}

    {owner && active && value.renewal === 'none' && <ActionForm secondary label="End Pro at expiry" submit={async () => {
      await api.request(path + '/subscription/cancel-renewal', 'PUT');
      await refresh(); return 'Cancellation recorded. Pro remains active until expiry.';
    }}><p>Your existing Pro access stays in place through the date shown above.</p></ActionForm>}

    {!!value.history.length && <>
      <h4>Subscription history</h4>
      <ul className="research-offers">{value.history.map(item => <li key={item.id}>
        <strong>{eventLabels[item.kind]}</strong> · {item.source === 'promotion' ? 'Promotion' : 'Operator'} · {date(item.recorded_at)}
        <p>Period ends {date(item.ends_at)}.</p>
      </li>)}</ul>
    </>}
  </details>;
}
