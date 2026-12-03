begin;

-- Marketplace data is separate from the existing savings ledger and personal stock.
create schema marketplace;
revoke all on schema marketplace from public, anon, authenticated;
grant usage on schema marketplace to authenticated;

create type marketplace.staff_role as enum (
  'owner', 'purchaser', 'approver', 'stock_clerk', 'catalog_manager', 'fulfillment_clerk'
);
create type marketplace.capability as enum ('buy_trade', 'sell');

create table marketplace.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table marketplace.businesses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references marketplace.profiles(user_id),
  creation_key uuid not null,
  legal_name text not null check (char_length(btrim(legal_name)) between 1 and 150),
  public_name text not null check (char_length(btrim(public_name)) between 1 and 100),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  unique (created_by, creation_key)
);

create table marketplace.business_locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references marketplace.businesses(id),
  label text not null check (char_length(btrim(label)) between 1 and 100),
  dispatch_area text not null check (char_length(btrim(dispatch_area)) between 1 and 120),
  active boolean not null default true,
  unique (business_id, id)
);
create unique index marketplace_location_label
  on marketplace.business_locations(business_id, lower(label));

create table marketplace.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references marketplace.businesses(id),
  user_id uuid not null references marketplace.profiles(user_id),
  status text not null default 'active' check (status in ('active', 'revoked')),
  location_scope text not null default 'assigned' check (location_scope in ('all', 'assigned')),
  joined_at timestamptz not null default now(),
  unique (business_id, user_id),
  unique (business_id, id)
);
create index marketplace_membership_user on marketplace.memberships(user_id, business_id);

create table marketplace.membership_roles (
  membership_id uuid not null references marketplace.memberships(id),
  role marketplace.staff_role not null,
  primary key (membership_id, role)
);

create table marketplace.location_grants (
  business_id uuid not null,
  membership_id uuid not null,
  location_id uuid not null,
  primary key (membership_id, location_id),
  foreign key (business_id, membership_id) references marketplace.memberships(business_id, id),
  foreign key (business_id, location_id) references marketplace.business_locations(business_id, id)
);

create table marketplace.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  invited_by uuid not null,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  token_digest bytea not null unique check (octet_length(token_digest) = 32),
  staff_role marketplace.staff_role not null check (staff_role <> 'owner'),
  expires_at timestamptz not null default now() + interval '72 hours',
  used_at timestamptz,
  accepted_by uuid references marketplace.profiles(user_id),
  revoked_at timestamptz,
  foreign key (business_id, invited_by) references marketplace.memberships(business_id, id),
  check ((used_at is null) = (accepted_by is null)),
  check (used_at is null or revoked_at is null)
);
create index marketplace_invite_business on marketplace.business_invites(business_id);

-- Privileged roles and reviewer assignments are provisioned by a database operator.
create table marketplace.platform_roles (
  user_id uuid not null references marketplace.profiles(user_id),
  role text not null check (role in ('reviewer', 'support', 'moderator', 'catalog_admin', 'ops')),
  active boolean not null default true,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table marketplace.verification_cases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  submitted_by uuid not null,
  assigned_to uuid references marketplace.profiles(user_id),
  reviewed_by uuid references marketplace.profiles(user_id),
  capability marketplace.capability not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  private_reason text check (char_length(private_reason) between 1 and 1000),
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (business_id, submitted_by) references marketplace.memberships(business_id, id),
  check (
    (status = 'pending' and reviewed_by is null and decided_at is null and private_reason is null)
    or (status <> 'pending' and reviewed_by is not null and decided_at is not null and private_reason is not null)
  )
);
create unique index marketplace_pending_verification
  on marketplace.verification_cases(business_id, capability) where status = 'pending';
create index marketplace_verification_assignee
  on marketplace.verification_cases(assigned_to, status);
create index marketplace_verification_history
  on marketplace.verification_cases(business_id, capability, decided_at desc) where decided_at is not null;

create table marketplace.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references marketplace.profiles(user_id),
  business_id uuid references marketplace.businesses(id),
  action text not null,
  target_id uuid not null,
  created_at timestamptz not null default now()
);
create index marketplace_audit_business on marketplace.audit_events(business_id, created_at);

alter table marketplace.profiles enable row level security;
alter table marketplace.businesses enable row level security;
alter table marketplace.business_locations enable row level security;
alter table marketplace.memberships enable row level security;
alter table marketplace.membership_roles enable row level security;
alter table marketplace.location_grants enable row level security;
alter table marketplace.business_invites enable row level security;
alter table marketplace.platform_roles enable row level security;
alter table marketplace.verification_cases enable row level security;
alter table marketplace.audit_events enable row level security;

revoke all on all tables in schema marketplace from public, anon, authenticated;

-- The functions bypass policy recursion but resolve permissions using the current actor.
create function marketplace.active_membership(p_business uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.id
    from marketplace.memberships m
    join marketplace.businesses b on b.id = m.business_id
    join marketplace.profiles p on p.user_id = m.user_id
    join auth.users u on u.id = p.user_id
   where m.business_id = p_business and m.user_id = (select auth.uid())
     and m.status = 'active' and b.status = 'active' and p.account_status = 'active'
     and u.email_confirmed_at is not null and nullif(btrim(u.email), '') is not null
$$;

create function marketplace.is_owner(p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from marketplace.membership_roles
     where membership_id = marketplace.active_membership(p_business) and role = 'owner'
  )
$$;

create function marketplace.has_location(p_business uuid, p_location uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from marketplace.memberships m
      join marketplace.business_locations l on l.business_id = m.business_id
     where m.id = marketplace.active_membership(p_business)
       and l.id = p_location and l.active
       and (m.location_scope = 'all' or exists (
         select 1 from marketplace.location_grants g
          where g.membership_id = m.id and g.location_id = l.id
       ))
  )
$$;

revoke all on all functions in schema marketplace from public, anon, authenticated;
grant execute on function marketplace.active_membership(uuid), marketplace.has_location(uuid, uuid) to authenticated;

create policy marketplace_profile_self on marketplace.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy marketplace_business_member on marketplace.businesses
  for select to authenticated using (marketplace.active_membership(id) is not null);
create policy marketplace_membership_self on marketplace.memberships
  for select to authenticated using (id = marketplace.active_membership(business_id));
create policy marketplace_roles_self on marketplace.membership_roles
  for select to authenticated using (exists (
    select 1 from marketplace.memberships m where m.id = membership_id
  ));
create policy marketplace_location_scope on marketplace.business_locations
  for select to authenticated using (marketplace.has_location(business_id, id));

grant select on marketplace.profiles, marketplace.businesses, marketplace.memberships,
  marketplace.membership_roles, marketplace.business_locations to authenticated;

commit;
