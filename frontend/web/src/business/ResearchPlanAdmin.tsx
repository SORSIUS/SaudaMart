import { useState } from 'react';
import type { MarketplaceApi } from './api';
import { ActionForm, field, LoadState, useResource } from './controls';

type Plan = { id: string; public_name: string; plan: 'free' | 'pro'; runs_used: number; imports_used: number; pro_until: string | null };

export function ResearchPlanAdmin({ api }: { api: MarketplaceApi }) {
  const [search, setSearch] = useState('');
  const path = '/research-admin';
  const { value: plans, error, refresh } = useResource<Plan[]>(api, path + '?search=' + encodeURIComponent(search));
  return <>
    <form className="business-form" onSubmit={event => {
      event.preventDefault();
      setSearch(field(new FormData(event.currentTarget), 'search'));
    }}>
      <fieldset><label>Find a business<input name="search" type="search" maxLength={100} /></label><button>Search</button></fieldset>
    </form>
    {!plans ? <LoadState error={error} retry={refresh} />
      : plans.length ? <ul className="research-offers">{plans.map(plan => <li key={plan.id}>
        <strong>{plan.public_name}</strong>
        <p>{plan.plan === 'pro' ? 'Pro' : 'Free'} · {plan.runs_used} runs · {plan.imports_used} import attempts this month</p>
        {plan.pro_until && <p>Pro expires {new Date(plan.pro_until).toLocaleDateString()}.</p>}
        <details><summary>Change plan for {plan.public_name}</summary>
          <ActionForm secondary label="Apply plan" submit={async data => {
            await api.request(path + '/' + plan.id, 'PUT', { pro_days: Number(field(data, 'duration')) });
            await refresh(); return 'Plan updated.';
          }}>
            <label>Plan duration<select name="duration" required defaultValue="">
              <option value="" disabled>Select plan</option><option value="0">End Pro at expiry</option>
              <option value="30">Pro for 30 days</option><option value="90">Pro for 90 days</option>
            </select></label>
          </ActionForm>
        </details>
      </li>)}</ul> : <p>No matching businesses.</p>}
  </>;
}
