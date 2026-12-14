# Paystack setup for VANTORA (test mode first)

This integration is intentionally locked to Paystack test credentials. It does not accept live credentials or live charges yet.

## Adult-managed merchant account

The Paystack merchant account and any legally binding onboarding must be owned or managed by an eligible adult. Do not falsify a date of birth or use someone else's identity without their informed consent.

## Create two test plans in Paystack

In the Paystack dashboard's test mode, create:
- VANTORA Plus monthly: NGN 20,000, interval monthly.
- VANTORA Plus annual: NGN 200,000, interval annually/yearly.

Copy each plan code. The integration checks the subscription webhook's plan code and amount against the selected VANTORA billing period.

## Configure Supabase Edge Function secrets

In Supabase Dashboard → Project Settings → Edge Functions → Secrets, set:

- `PAYSTACK_MODE=test`
- `PAYSTACK_SECRET_KEY=sk_test_...`
- `PAYSTACK_PLUS_MONTHLY_PLAN_CODE=PLN_...`
- `PAYSTACK_PLUS_ANNUAL_PLAN_CODE=PLN_...`
- `VANTORA_SITE_URL=https://channelguard-next.vercel.app`

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Never paste secret keys into chat, source files, GitHub, or browser-side environment variables.

## Configure Paystack webhooks

Set the webhook URL to:

`https://fpblfuzzshvegossqypf.supabase.co/functions/v1/paystack-webhook`

Use the test-mode webhook configuration. The endpoint verifies Paystack's `x-paystack-signature` HMAC using the test secret key. Do not configure a live webhook until VANTORA's live billing launch has been separately reviewed and approved.

## Function endpoints

- `paystack-initialize`: authenticated checkout initialization for campaign budgets and Plus.
- `paystack-verify`: authenticated server-side transaction verification after checkout.
- `paystack-webhook`: signature-verified event processing for payment, renewal, failure, cancellation and refund events.
- `paystack-cancel-subscription`: authenticated owner-only renewal cancellation.

## Current launch safeguards

- Campaign checkout is available only for a seller's approved, unpaid NGN campaign with a minimum budget of ₦3,500.
- Plus prices are ₦20,000 monthly and ₦200,000 annually.
- Campaign budgets and Plus subscriptions are separate transactions.
- A browser redirect alone never activates a paid feature.
- Campaign activation requires a verified matching amount, currency, campaign owner and approval state.
- Plus entitlements are written to the server-managed subscription records only after Paystack subscription events and payment confirmation.
- Cancellation turns off renewal while preserving access through the current paid period.
- Failed and refunded payments are recorded; refunds revoke the related paid entitlement.
- Live mode is deliberately rejected by the current functions.

## Before live launch

A separate release must:
1. Complete adult-managed merchant verification.
2. Confirm Paystack's live recurring plan codes and plan intervals.
3. Update the webhook signature verifier to accept the live secret only after approval.
4. Review live refund, dispute, chargeback and customer-support handling.
5. Run end-to-end tests with test cards and Paystack webhook retries.
6. Confirm the legal seller/merchant, terms, privacy and refund policies.
7. Enable live mode deliberately; never just swap a secret key.
