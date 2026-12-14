# VANTORA

VANTORA is a customer-acquisition network designed to connect real buyer demand with relevant businesses and measure meaningful outcomes.

## Commercial model

- Buyers can discover offers and submit requests without paying a seller subscription.
- Sellers do not receive a free customer-acquisition tier. Campaign activation requires a paid campaign purchase or an active subscription.
- Pay-as-you-go gives businesses campaign access when needed.
- VANTORA Plus and Enterprise subscriptions add campaign capacity, advanced reporting, automation and priority capabilities.
- Founder/admin access is a separate role with full operational controls and no subscription or platform commission during internal testing.
- Do not collect payments or claim paid campaign activation until billing, refunds, disputes and entitlements are implemented and tested.

## Product scope

1. Seller onboarding for products, services and existing checkout/store URLs.
2. Buyer requests with budget, market, timing and fulfilment preferences.
3. Buyer-to-seller matching with clear relevance reasons.
4. Referral and order tracking that separates clicks, enquiries, seller-reported orders and buyer-confirmed outcomes.
5. Trust, moderation, privacy controls and dispute handling.
6. Founder testing mode with no real charges, no commissions and no fabricated buyers or sales.

## First-release boundaries

- Prove the buyer-demand, matching and outcome-tracking loop before expanding into broad AI assistants or complex store integrations.
- Start with manual checkout URLs and transparent referral tracking. Do not describe an integration as automatic unless implemented and tested.
- Never promise guaranteed or daily sales.
- Buyer confirmation is not independent payment verification.
- Collect only necessary personal data and protect buyer contact details.

## Technical direction

- Next.js + TypeScript on Vercel.
- Supabase for PostgreSQL and authentication.
- GitHub is the source of truth.
- Keep secrets server-side; never expose service-role keys in browser code.
- Enable and test RLS for all exposed tables.

## Safeguards

- Never modify the legacy ChannelGuard repository or project.
- Never invent buyers, users, partnerships, sales or integrations.
- No public seller campaign can be activated before paid entitlements and billing controls are operational.
