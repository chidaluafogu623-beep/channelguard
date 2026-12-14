# VANTORA Paystack billing setup

This integration is intentionally locked to Paystack test mode. Do not enable live payments until the merchant account is owned and managed by an eligible adult, the business verification is complete, and VANTORA's billing/refund terms have been reviewed.

## What is implemented

- Campaign budget checkout (NGN, minimum ₦3,500).
- VANTORA Plus checkout at the planned prices: ₦20,000 monthly or ₦200,000 annually.
- Server-side transaction verification and signed webhook processing.
- Subscription entitlement synchronization, failed-payment handling, refunds and renewal cancellation.
- Seller-visible billing history.

The integration does not guarantee campaign reach or sales. Campaign spend is recorded as the seller's budget; distribution volume must be measured against actual channel inventory and performance.

## Before connecting Paystack

1. Have an eligible adult account owner create and verify the Paystack merchant account.
2. Use the Paystack **Test** environment first.
3. Create two recurring plans in Paystack Test:
   - VANTORA Plus Monthly: NGN 20,000, interval monthly.
   - VANTORA Plus Annual: NGN 200,000, interval annually.
4. Copy the two test plan codes.

Do not paste secret keys into GitHub, chat, client-side code, or public environment variables.

## Supabase Edge Function secrets

In the Supabase project dashboard, open Edge Functions → Secrets and add:

- `PAYSTACK_MODE=test`
- `PAYSTACK_SECRET_KEY=sk_test_...`
- `PAYSTACK_PLUS_MONTHLY_PLAN_CODE=PLN_...`
- `PAYSTACK_PLUS_ANNUAL_PLAN_CODE=PLN_...`
- `VANTORA_SITE_URL=https://channelguard-next.vercel.app`

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Never put the service-role key in the browser.

The current code refuses checkout unless `PAYSTACK_MODE` is `test` and the secret starts with `sk_test_`. Live keys are deliberately rejected.

## Paystack webhook

Set the webhook URL in the Paystack Test dashboard to:

`https://fpblfuzzshvegossqypf.supabase.co/functions/v1/paystack-webhook`

Enable the event types consumed by the current handler:

- `charge.success`
- `subscription.create`
- `invoice.payment_failed`
- `subscription.not_renew`
- `subscription.disable`
- `refund.processed`

The webhook verifies the Paystack `x-paystack-signature` HMAC-SHA512 header against the raw request body using the test secret key. Keep the webhook endpoint public to Paystack; signature verification is its authentication.

## Test checklist

- A buyer cannot initialize a payment for another seller's campaign.
- Campaign checkout is blocked until the campaign is approved.
- A campaign activates only after server verification of the exact NGN amount and currency.
- A Plus checkout requires the saved Plus plan and matching billing period.
- The recurring plan code and exact expected amount are checked before Plus access is granted.
- Duplicate webhook deliveries do not duplicate payment effects.
- Failed charges do not activate access.
- Refunds update the transaction and campaign state.
- Turning off renewal keeps paid access until the current period ends.

## Production launch gate

Do not switch this code to live mode until all of the following are true:

- Adult-managed Paystack live merchant account approved.
- Live monthly and annual plan codes created and checked.
- Live secret stored only in Supabase Edge Function secrets.
- Webhook endpoint configured and tested with Paystack.
- Test payments, renewals, cancellations, failures and refunds pass.
- Customer-facing renewal, cancellation, refund and support terms are published.
- VANTORA has a measured campaign delivery model and does not imply a budget guarantees a number of customers.
