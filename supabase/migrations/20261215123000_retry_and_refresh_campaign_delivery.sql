do $$
begin
  if exists (select 1 from cron.job where jobname = 'vantora-campaign-delivery-refresh') then
    perform cron.unschedule('vantora-campaign-delivery-refresh');
  end if;
end $$;

select cron.schedule(
  'vantora-campaign-delivery-refresh',
  '*/15 * * * *',
  $job$
    update public.campaign_delivery_jobs j
       set status = 'queued',
           queued_at = now(),
           updated_at = now(),
           last_error = null
      from public.seller_campaigns c
     where c.id = j.campaign_id
       and c.seller_id = j.seller_id
       and c.status = 'active'
       and c.payment_status = 'paid'
       and c.approval_status = 'approved'
       and c.starts_at <= now()
       and c.ends_at > now()
       and j.attempts < 3
       and (
         (j.status = 'failed' and j.updated_at < now() - interval '15 minutes')
         or (j.status = 'processing' and j.started_at < now() - interval '20 minutes')
         or (j.status = 'completed' and j.updated_at < now() - interval '4 hours')
       );

    select net.http_post(
      url := 'https://fpblfuzzshvegossqypf.supabase.co/functions/v1/vantora-campaign-delivery',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-vantora-cron-token',(select decrypted_secret from vault.decrypted_secrets where name='VANTORA_CRON_TOKEN')
      ),
      body := '{"trigger":"scheduled_campaign_refresh"}'::jsonb
    );
  $job$
);