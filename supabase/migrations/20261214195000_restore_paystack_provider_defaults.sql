alter table public.billing_transactions alter column provider set default 'paystack';
alter table public.billing_subscriptions alter column provider set default 'paystack';