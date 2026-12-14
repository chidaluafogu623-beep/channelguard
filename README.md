# ChannelGuard

A buyer-demand and customer-acquisition platform that helps businesses find relevant customers and measure completed sales.

## Product principle

ChannelGuard must create measurable buyer-to-seller connections, not sell empty impressions, clicks, or unqualified leads. It must never claim that a seller will receive guaranteed or daily sales.

## Initial product scope

1. **Seller onboarding** — sellers submit a product or service, price, target market, fulfilment details, and an existing checkout/store URL (or request a simple ChannelGuard offer page).
2. **Buyer requests** — buyers can describe what they need, budget, location/market, timing, and fulfilment preferences.
3. **Matching** — match relevant buyer requests to eligible sellers and explain why each offer is relevant.
4. **Referral and order tracking** — track attributable visits and buyer enquiries; distinguish clicks, enquiries, seller-confirmed orders, and independently verified completed purchases.
5. **Trust and moderation** — review listings, prevent spam and misleading claims, and provide clear reporting/dispute states.
6. **Pilot mode** — free internal testing, no real campaign charges, no commissions, no paid advertising, and no fabricated buyers or sales.

## First release boundaries

- Focus on buyer demand, matching, and transparent outcome tracking.
- No broad AI assistant, marketing autopilot, or multi-platform store integrations until the core acquisition loop is proven.
- Begin with manual store/checkout URLs and transparent referral tracking. Do not describe an integration as automatic unless it is implemented and tested.
- No real-money charging or commission collection in the pilot.
- Collect only necessary personal data; obtain clear consent and protect buyer contact details.
- Sellers must be able to correct or dispute attribution and order status.

## Technical direction

- Next.js + TypeScript application deployed on Vercel.
- Supabase for PostgreSQL, authentication, and storage where needed.
- GitHub is the source of truth.
- Use environment variables for secrets. Never commit credentials or expose service-role keys in browser code.
- Enable Row Level Security for every exposed database table and test access policies.

## Build sequence

1. Establish this separate repository and product scope.
2. Provision a separate Supabase project after the owner confirms the organisation.
3. Build and test the database schema and access policies.
4. Build the first usable buyer/seller flows.
5. Connect this repository to a separate Vercel project.
6. Test preview and production behavior before announcing launch.

## Non-negotiable safeguards

- Never modify or deploy the legacy ChannelGuard project/repository as part of this build.
- Never invent users, buyers, partners, sales, or integration capabilities.
- Keep pilot functionality free of real charges.
- Verify each feature before marking it complete.
