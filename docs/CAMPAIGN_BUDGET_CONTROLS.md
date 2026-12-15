# Campaign budget and delivery controls

## How spend is calculated

VANTORA records one spend-ledger row for each unique buyer introduction produced by an eligible paid campaign. The amount is the configured qualified-lead price. The database serializes delivery per campaign, checks the remaining budget before creating introductions, and marks the campaign completed when its budget is exhausted.

The ledger is append-only from the application: sellers can read only their own ledger rows; browser clients cannot insert, update, or delete spend records. The delivery RPC is executable only by the Supabase service role.

## Safe default

The initial `campaign_pricing_config` row is deliberately disabled and has no qualified-lead price. While disabled:

- The delivery worker pauses queued jobs.
- It does not introduce buyers or create qualified-lead events.
- The database RPC rejects delivery even if a worker is called directly.
- The seller workspace reports spend and remaining budget from the ledger.

Do not enable pricing until the platform has approved its per-qualified-lead price, currency, billing terms, refunds/disputes process, and payment provider.

## Configure pricing after approval

Only an authorised platform operator should run this in the Supabase SQL Editor after billing is approved. Replace the placeholder with the platform-approved amount; do not use a sample value.

```sql
update public.campaign_pricing_config
set qualified_lead_cost = <APPROVED_AMOUNT>,
    currency = 'NGN',
    enabled = true,
    updated_at = now()
where id = true;
```

To pause delivery immediately:

```sql
update public.campaign_pricing_config
set enabled = false, updated_at = now()
where id = true;
```

When pricing is re-enabled, the worker requeues only jobs it previously paused specifically because pricing was not configured.

## Verification checklist

- Confirm the singleton config is disabled and the price is NULL before billing approval.
- Confirm `campaign_spend_ledger` has RLS enabled and sellers can select only rows with their own `seller_id`.
- Confirm `record_campaign_delivery_batch` is executable only by `service_role`.
- Run a controlled test campaign with a known test price and budget in a non-production environment.
- Verify duplicate deliveries create no duplicate recipient or ledger row.
- Verify the last available budget fraction cannot exceed the configured price per lead.
- Verify a campaign becomes completed at the budget cap.
- Verify disabling pricing pauses queued jobs and enabling it resumes only those pricing-paused jobs.

No live billing or production campaign should be enabled as part of these checks.
