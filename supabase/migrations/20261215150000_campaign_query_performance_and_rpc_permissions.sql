-- Improve lookup performance for campaign delivery, attribution and referrals.
create index if not exists billing_transactions_campaign_id_idx on public.billing_transactions (campaign_id);
create index if not exists campaign_delivery_jobs_seller_id_idx on public.campaign_delivery_jobs (seller_id);
create index if not exists campaign_delivery_recipients_buyer_id_idx on public.campaign_delivery_recipients (buyer_id);
create index if not exists campaign_delivery_recipients_buyer_request_id_idx on public.campaign_delivery_recipients (buyer_request_id);
create index if not exists campaign_delivery_recipients_match_id_idx on public.campaign_delivery_recipients (match_id);
create index if not exists campaign_events_listing_id_idx on public.campaign_events (listing_id);
create index if not exists matches_listing_id_idx on public.matches (listing_id);
create index if not exists referral_events_match_id_idx on public.referral_events (match_id);
create index if not exists sale_reports_buyer_id_idx on public.sale_reports (buyer_id);
create index if not exists sale_reports_listing_id_idx on public.sale_reports (listing_id);
create index if not exists sale_reports_match_id_idx on public.sale_reports (match_id);

-- These SECURITY DEFINER RPCs validate auth.uid() and are only needed by signed-in users.
revoke execute on function public.find_buyer_demand_matches(uuid) from public, anon;
grant execute on function public.find_buyer_demand_matches(uuid) to authenticated;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
revoke execute on function public.record_campaign_event(uuid, text) from public, anon;
grant execute on function public.record_campaign_event(uuid, text) to authenticated;
