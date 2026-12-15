alter table public.seller_campaigns drop constraint if exists seller_campaigns_budget_amount_min_check;

create or replace function public.set_campaign_pricing_and_enforce_capacity()
returns trigger language plpgsql security definer set search_path = public as $function$
declare v_plus boolean := false; v_limit integer := 2; v_count integer := 0;
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.seller_id::text, 0));
    select exists (select 1 from public.seller_subscriptions s where s.seller_id = new.seller_id and s.plan_code = 'plus' and s.status = 'active' and (s.current_period_end is null or s.current_period_end > now())) into v_plus;
    if v_plus then v_limit := 20; end if;
    select count(*) into v_count from public.seller_campaigns c where c.seller_id = new.seller_id and c.created_at >= date_trunc('month', now()) and c.status <> 'deleted';
    if v_count >= v_limit then raise exception 'Campaign limit reached for your plan. Campaign Access allows 2 campaign briefs per month; VANTORA Plus allows 20.'; end if;
  end if;
  new.currency := 'NGN';
  if new.budget_amount is null or new.budget_amount <= 0 then raise exception 'Enter a campaign budget greater than zero.'; end if;
  if new.duration_days is null or new.duration_days < 1 or new.duration_days > 90 then raise exception 'Campaign duration must be between 1 and 90 days.'; end if;
  new.platform_fee_amount := 0; new.platform_fee_currency := 'NGN'; new.total_due_amount := new.budget_amount;
  return new;
end; $function$;

create or replace function public.record_campaign_delivery_batch(p_campaign_id uuid,p_listing_id uuid,p_seller_id uuid,p_matches jsonb)
returns integer language plpgsql security definer set search_path = public as $function$
declare v_count integer := 0;
begin
  perform 1 from public.seller_campaigns c where c.id=p_campaign_id and c.seller_id=p_seller_id and c.listing_id=p_listing_id and c.status='active' and c.payment_status='paid' and c.approval_status='approved' and c.starts_at<=now() and c.ends_at>now() for update;
  if not found then raise exception 'Campaign is not eligible for delivery.'; end if;
  if p_matches is null or jsonb_typeof(p_matches)<>'array' then raise exception 'Delivery matches must be a JSON array.'; end if;
  with input_matches as (
    select distinct x.buyer_request_id,x.buyer_id,x.match_reason from jsonb_to_recordset(p_matches) as x(buyer_request_id uuid,buyer_id uuid,match_reason text)
    where x.buyer_request_id is not null and x.buyer_id is not null and x.buyer_id<>p_seller_id
  ),
  inserted_matches as (
    insert into public.matches(buyer_request_id,listing_id,buyer_id,seller_id,match_reason,status)
    select buyer_request_id,p_listing_id,buyer_id,p_seller_id,left(coalesce(match_reason,'Relevant VANTORA campaign match.'),1000),'suggested'
    from input_matches on conflict (buyer_request_id,listing_id) do nothing returning id,buyer_request_id,buyer_id
  ),
  inserted_recipients as (
    insert into public.campaign_delivery_recipients(campaign_id,seller_id,buyer_request_id,buyer_id,match_id,channel,status)
    select p_campaign_id,p_seller_id,buyer_request_id,buyer_id,id,'vantora_buyer_requests','introduced'
    from inserted_matches on conflict (campaign_id,buyer_request_id) do nothing returning buyer_request_id,buyer_id
  ),
  lead_events as (
    insert into public.campaign_events(campaign_id,listing_id,actor_id,event_type)
    select p_campaign_id,p_listing_id,buyer_id,'qualified_lead' from inserted_recipients returning id
  ),
  notifications as (
    insert into public.user_notifications(user_id,notification_type,title,body,href)
    select n.user_id,'new_match',n.title,n.body,'/dashboard'
    from inserted_recipients r cross join lateral (
      values
        (r.buyer_id,'A business responded to your request'::text,'A VANTORA campaign introduced an offer for your buyer request. Review it in your workspace.'::text),
        (p_seller_id,'A campaign found a relevant buyer'::text,'Your VANTORA campaign introduced your offer to a buyer with a matching open request. Review the connection in your workspace.'::text)
    ) as n(user_id,title,body) returning id
  )
  select count(*) into v_count from inserted_recipients;
  return v_count;
end; $function$;

revoke all on function public.record_campaign_delivery_batch(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_campaign_delivery_batch(uuid,uuid,uuid,jsonb) to service_role;

update public.seller_campaigns set status='completed',updated_at=now() where status='active' and ends_at is not null and ends_at<=now();

select cron.alter_job(8,command := $cron$
  update public.seller_campaigns set status='completed',updated_at=now() where status='active' and ends_at is not null and ends_at<=now();
  update public.campaign_delivery_jobs j set status='queued',queued_at=now(),updated_at=now(),last_error=null
  from public.seller_campaigns c
  where c.id=j.campaign_id and c.seller_id=j.seller_id and c.status='active' and c.payment_status='paid' and c.approval_status='approved' and c.starts_at<=now() and c.ends_at>now() and j.attempts<3
  and ((j.status='failed' and j.updated_at<now()-interval '15 minutes') or (j.status='processing' and j.started_at<now()-interval '20 minutes') or (j.status='completed' and j.updated_at<now()-interval '4 hours'));
  select net.http_post(url:='https://fpblfuzzshvegossqypf.supabase.co/functions/v1/vantora-campaign-delivery',headers:=jsonb_build_object('Content-Type','application/json','x-vantora-cron-token',(select decrypted_secret from vault.decrypted_secrets where name='VANTORA_CRON_TOKEN')),body:='{"trigger":"scheduled_campaign_refresh"}'::jsonb);
$cron$);
