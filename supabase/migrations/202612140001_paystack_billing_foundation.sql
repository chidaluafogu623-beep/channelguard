create table if not exists public.billing_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('campaign_budget','plus_subscription')),
  campaign_id uuid references public.seller_campaigns(id) on delete set null,
  billing_period text check (billing_period in ('monthly','annual')),
  provider text not null default 'paystack' check (provider in ('paystack')),
  reference text not null unique,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'initialized' check (status in ('initialized','pending','paid','failed','refunded')),
  provider_transaction_id text,
  provider_customer_code text,
  authorization_url text,
  paid_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint billing_transactions_purpose_shape check (
    (purpose = 'campaign_budget' and campaign_id is not null and billing_period is null)
    or (purpose = 'plus_subscription' and campaign_id is null and billing_period is not null)
  )
);
create unique index if not exists billing_transactions_provider_transaction_uidx on public.billing_transactions(provider, provider_transaction_id) where provider_transaction_id is not null;
create index if not exists billing_transactions_user_created_idx on public.billing_transactions(user_id, created_at desc);
alter table public.billing_transactions enable row level security;
drop policy if exists "Users read own billing transactions" on public.billing_transactions;
create policy "Users read own billing transactions" on public.billing_transactions for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.billing_transactions from anon, authenticated;
grant select on public.billing_transactions to authenticated;

create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'paystack' check (provider in ('paystack')),
  provider_customer_code text,
  provider_subscription_code text unique,
  provider_email_token text,
  provider_plan_code text,
  billing_period text not null check (billing_period in ('monthly','annual')),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'pending' check (status in ('pending','active','non_renewing','past_due','cancelled','expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  last_payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists billing_subscriptions_one_active_per_user on public.billing_subscriptions(user_id) where status in ('active','non_renewing','past_due');
create index if not exists billing_subscriptions_user_idx on public.billing_subscriptions(user_id, created_at desc);
alter table public.billing_subscriptions enable row level security;
drop policy if exists "Users read own billing subscriptions" on public.billing_subscriptions;
create policy "Users read own billing subscriptions" on public.billing_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.billing_subscriptions from anon, authenticated;
grant select on public.billing_subscriptions to authenticated;

create table if not exists public.paystack_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text unique,
  event_type text not null,
  transaction_reference text,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  processing_error text,
  created_at timestamptz not null default now()
);
alter table public.paystack_webhook_events enable row level security;
revoke all on public.paystack_webhook_events from anon, authenticated;

alter table public.campaign_payments add column if not exists transaction_reference text;
create unique index if not exists campaign_payments_transaction_reference_uidx on public.campaign_payments(transaction_reference) where transaction_reference is not null;

comment on table public.billing_transactions is 'Server-managed Paystack transaction ledger. Client access is read-only and owner-scoped.';
comment on table public.billing_subscriptions is 'Server-managed subscription entitlement ledger. Client access is read-only and owner-scoped.';
comment on table public.paystack_webhook_events is 'Private idempotency and audit log for verified Paystack webhooks.';
