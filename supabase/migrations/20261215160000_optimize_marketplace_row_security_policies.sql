-- Evaluate auth identity once per statement in row policies.
alter policy "Sellers read own campaign delivery jobs"
on public.campaign_delivery_jobs
using (seller_id = (select auth.uid()));

alter policy "Sellers read own campaign delivery recipients"
on public.campaign_delivery_recipients
using (seller_id = (select auth.uid()));

alter policy "Buyer or seller can create valid match"
on public.matches
with check (
  (
    ((select auth.uid()) = buyer_id)
    and exists (
      select 1 from public.buyer_requests br
      where br.id = matches.buyer_request_id
        and br.buyer_id = (select auth.uid())
    )
    and exists (
      select 1 from public.listings l
      where l.id = matches.listing_id
        and l.seller_id = matches.seller_id
        and l.status = 'published'
    )
  )
  or
  (
    ((select auth.uid()) = seller_id)
    and exists (
      select 1 from public.listings l
      where l.id = matches.listing_id
        and l.seller_id = (select auth.uid())
        and l.status = 'published'
    )
    and exists (
      select 1 from public.buyer_requests br
      where br.id = matches.buyer_request_id
        and br.buyer_id = matches.buyer_id
        and br.status = 'open'
        and br.publicly_discoverable is true
    )
  )
);

alter policy "Users can mark their own notifications read"
on public.user_notifications
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

alter policy "Users can read their own notifications"
on public.user_notifications
using (user_id = (select auth.uid()));

-- Keep seller and platform-admin visibility in one SELECT policy.
alter policy "Sellers read own campaigns"
on public.seller_campaigns
using (
  seller_id = (select auth.uid())
  or (select public.is_platform_admin())
);
drop policy "Platform admins read campaign reviews" on public.seller_campaigns;
