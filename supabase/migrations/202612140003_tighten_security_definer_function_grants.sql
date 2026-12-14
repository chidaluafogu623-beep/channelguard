revoke all on function public.find_buyer_demand_matches(uuid) from public, anon;
grant execute on function public.find_buyer_demand_matches(uuid) to authenticated;
revoke all on function public.notify_match_participant() from public, anon, authenticated;
revoke all on function public.queue_eligible_campaign_delivery() from public, anon, authenticated;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
revoke all on function public.record_campaign_event(uuid,text) from public, anon;
grant execute on function public.record_campaign_event(uuid,text) to authenticated;
