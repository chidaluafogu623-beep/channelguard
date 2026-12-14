# Paystack billing setup (VANTORA)

## Current safety state

- The first integration is restricted to Paystack **test mode**.
- The Edge Functions reject live-mode keys and do not accept real charges.
- No Paystack account, API key, plan code, or webhook secret is stored in this repository.
- Live billing must remain disabled until an eligible adult-managed merchant account has completed provider verification and the platform's legal, refund, and support processes are ready.

## Supabase Edge Function secrets

Set these as Supabase Edge Function secrets, never as `NEXT_PUBLIC_*` variables and never in browser code:

- `PAYSTACK_MODE=test`
- `PAYSTACK_SECRET_KEY` = Paystack test secret key (`sk_test_...`)
- `PAYSTACK_WEBHOOK_SECRET` = test webhook signing secret (`whsec_...`)
- `PAYSTACK_PLUS_MONTHLY_PLAN_CODE` = test plan code for NGN 20,000 billed monthly
- `PAYSTACK_PLUS_ANNUAL_PLAN_CODE` = test plan code for NGN 200,000 billed yearly
- `VANTORA_SITE_URL=https://channelguard-next.vercel.app`

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Never expose the service-role key in the Next.js client.

The Paystack plan amounts and intervals must match the VANTORA target prices exactly. The integration checks the received amount in kobo before granting entitlements.

## Functions

| Function | JWT verification | Purpose |
| --- | --- | --- |
| `paystack-initialize` | On | Creates a server-side Paystack checkout for an approved campaign or selected Plus plan |
| `paystack-verify` | On | Authenticates the owner and verifies a returned transaction directly with Paystack |\n| `paystack-cancel-subscription` | On | Disables the owner’s recurring subscription in Paystack test mode |
| `paystack-webhook` | Off | Validates Paystack's webhook signature before processing asynchronous payment/subscription events |

Webhook URL after deployment:

`https://fpblfuzzshvegossqypf.supabase.co/functions/v1/paystack-webhook`

Configure the webhook in the Paystack **test** dashboard. Subscribe to at least `charge.success`, `subscription.create`, `invoice.payment_failed`, `subscription.not_renew`, `subscription.disable`, and `refund.processed`.

## Initial supported billing

- Campaign budget: NGN only, minimum ₦3,500. The selected budget is the spend amount; it is not a fixed VANTORA fee.
- VANTORA Plus: ₦20,000 monthly or ₦200,000 annually.
- Campaign checkout is available only after a campaign is approved.
- Campaign and subscription entitlements are recorded server-side.
- Browser redirects are not proof of payment. Webhook signatures and direct provider verification are used.
- Other currencies and other payment providers are not enabled in this first pass.

## Deployment order

1. Add the test secrets and create the two test subscription plans in Paystack.
2. Deploy the three Supabase Edge Functions with the JWT settings shown above.
3. Register the webhook URL in Paystack test mode.
4. Deploy the Next.js repository to Vercel.
5. Run test payments and test subscription lifecycle events before considering live mode.

Do not switch `PAYSTACK_MODE` to live or add a live secret until adult-managed merchant onboarding and an explicit launch review are complete.
