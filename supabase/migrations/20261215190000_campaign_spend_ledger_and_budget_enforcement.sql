create table if not exists public.campaign_pricing_config (
  id boolean primary key default true check (id = true),
  qualified_lead_cost numeric(14,2),
  currency text not null default 'NGN',
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint campaign_pricing_cost_positive_when_enabled
    check (not enabled or (qualified_lead_cost is not null and qualified_lead_cost > 0))
);

insert into public.campaign_pricing_config (id, qualified_lead_cost, currency, enabled)
values (true, null, 'NGN', false)
on conflict (id) do nothing;

create table if not exists public.campaign_spend_ledger (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.seller_campaigns(id) on delete restrict,
  recipient_id uuid not null unique references public.campaign_delivery_recipients(id) on delete restrict,
  seller_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null,
  created_at timestamptz not null default now()
);

create index if not exists campaign_spend_ledger_campaign_idx
  on public.campaign_spend_ledger (campaign_id, created_at);
create index if not exists campaign_spend_ledger_seller_idx
  on public.campaign_spend_ledger (seller_id, created_at desc);

alter table public.campaign_pricing_config enable row level security;
alter table public.campaign_spend_ledger enable row level security;

drop policy if exists "Sellers can view their campaign spend" on public.campaign_spend_ledger;
create policy "Sellers can view their campaign spend"
  on public.campaign_spend_ledger for select to authenticated
  using (seller_id = (select auth.uid()));

revoke all on public.campaign_pricing_config from anon, authenticated;
revoke all on public.campaign_spend_ledger from anon, authenticated;
grant select on public.campaign_spend_ledger to authenticated;
grant all on public.campaign_pricing_config to service_role;
grant all on public.campaign_spend_ledger to service_role;

create or replace function public.record_campaign_delivery_batch(
  p_campaign_id uuid, p_listing_id uuid, p_seller_id uuid, p_matches jsonb
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_count integer := 0;
  v_budget numeric(14,2);
  v_spent numeric(14,2);
  v_cost numeric(14,2);
  v_currency text;
  v_campaign_currency text;
  v_capacity integer;
begin
  select c.budget_amount, c.currency into v_budget, v_campaign_currency
  from public.seller_campaigns c
  where c.id = p_campaign_id and c.seller_id = p_seller_id
    and c.listing_id = p_listing_id and c.status = 'active'
    and c.payment_status = 'paid' and c.approval_status = 'approved'
    and c.starts_at <= now() and c.ends_at > now()
  for update;
  if not found then raise exception 'Campaign is not eligible for delivery.'; end if;
  if p_matches is null or jsonb_typeof(p_matches) <> 'array' then
    raise exception 'Delivery matches must be a JSON array.';
  end if;

  select pc.qualified_lead_cost, pc.currency into v_cost, v_currency
  from public.campaign_pricing_config pc
  where pc.id = true and pc.enabled is true and pc.qualified_lead_cost > 0
  for share;
  if not found then
    raise exception 'Campaign delivery is paused: qualified-lead pricing has not been configured.';
  end if;
  if upper(trim(v_currency)) <> upper(trim(v_campaign_currency)) then
    raise exception 'Campaign currency does not match the configured qualified-lead price.';
  end if;

  select coalesce(sum(l.amount), 0) into v_spent
  from public.campaign_spend_ledger l where l.campaign_id = p_campaign_id;
  v_capacity := floor(greatest(v_budget - v_spent, 0) / v_cost)::integer;
  if v_capacity <= 0 then
    update public.seller_campaigns set status = 'completed', updated_at = now()
    where id = p_campaign_id and status = 'active';
    return 0;
  end if;

  with input_matches as (
    select distinct on (x.buyer_request_id)
      x.buyer_request_id, x.buyer_id, x.match_reason
    from jsonb_to_recordset(p_matches) as x(
      buyer_request_id uuid, buyer_id uuid, match_reason text
    )
    join public.buyer_requests br
      on br.id = x.buyer_request_id and br.buyer_id = x.buyer_id
    where x.buyer_request_id is not null and x.buyer_id is not null
      and x.buyer_id <> p_seller_id and br.status = 'open'
      and br.publicly_discoverable is true
    order by x.buyer_request_id
  ),
  inserted_matches as (
    insert into public.matches(
      buyer_request_id, listing_id, buyer_id, seller_id, match_reason, status
    )
    select buyer_request_id, p_listing_id, buyer_id, p_seller_id,
      left(coalesce(match_reason, 'Relevant VANTORA campaign match.'), 1000), 'suggested'
    from input_matches order by buyer_request_id limit v_capacity
    on conflict (buyer_request_id, listing_id) do nothing
    returning id, buyer_request_id, buyer_id
  ),
  inserted_recipients as (
    insert into public.campaign_delivery_recipients(
      campaign_id, seller_id, buyer_request_id, buyer_id, match_id, channel, status
    )
    select p_campaign_id, p_seller_id, buyer_request_id, buyer_id, id,
      'vantora_buyer_requests', 'introduced'
    from inserted_matches
    on conflict (campaign_id, buyer_request_id) do nothing
    returning id, buyer_id
  ),
  spend_entries as (
    insert into public.campaign_spend_ledger(
      campaign_id, recipient_id, seller_id, amount, currency
    )
    select p_campaign_id, r.id, p_seller_id, v_cost, v_currency
    from inserted_recipients r returning id
  ),
  lead_events as (
    insert into public.campaign_events(campaign_id, listing_id, actor_id, event_type)
    select p_campaign_id, p_listing_id, r.buyer_id, 'qualified_lead'
    from inserted_recipients r returning id
  ),
  notifications as (
    insert into public.user_notifications(user_id, notification_type, title, body, href)
    select n.user_id, 'new_match', n.title, n.body, '/dashboard'
    from inserted_recipients r
    cross join lateral (
      values
        (r.buyer_id, 'A business responded to your request'::text,
         'A VANTORA campaign introduced an offer for your buyer request. Review it in your workspace.'::text),
        (p_seller_id, 'A campaign found a relevant buyer'::text,
         'Your VANTORA campaign introduced your offer to a buyer with a matching open request. Review the connection in your workspace.'::text)
    ) as n(user_id, title, body) returning id
  )
  select count(*) into v_count from inserted_recipients;

  select coalesce(sum(l.amount), 0) into v_spent
  from public.campaign_spend_ledger l where l.campaign_id = p_campaign_id;
  if v_spent >= v_budget then
    update public.seller_campaigns set status = 'completed', updated_at = now()
    where id = p_campaign_id and status = 'active';
  end if;
  return v_count;
end;
$function$;

revoke all on function public.record_campaign_delivery_batch(uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_campaign_delivery_batch(uuid, uuid, uuid, jsonb)
  to service_role;
