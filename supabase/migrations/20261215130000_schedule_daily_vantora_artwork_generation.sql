do $$
begin
  if exists (select 1 from cron.job where jobname = 'vantora-daily-artwork-generation') then
    perform cron.unschedule('vantora-daily-artwork-generation');
  end if;
end $$;

select cron.schedule(
  'vantora-daily-artwork-generation',
  '30 5 * * *',
  $job$
    select net.http_post(
      url := 'https://fpblfuzzshvegossqypf.supabase.co/functions/v1/vantora-artwork',
      headers := jsonb_build_object('Content-Type','application/json','x-vantora-cron-token',(select decrypted_secret from vault.decrypted_secrets where name='VANTORA_CRON_TOKEN')),
      body := '{"theme":"buyers"}'::jsonb
    );
    select net.http_post(
      url := 'https://fpblfuzzshvegossqypf.supabase.co/functions/v1/vantora-artwork',
      headers := jsonb_build_object('Content-Type','application/json','x-vantora-cron-token',(select decrypted_secret from vault.decrypted_secrets where name='VANTORA_CRON_TOKEN')),
      body := '{"theme":"sellers"}'::jsonb
    );
    select net.http_post(
      url := 'https://fpblfuzzshvegossqypf.supabase.co/functions/v1/vantora-artwork',
      headers := jsonb_build_object('Content-Type','application/json','x-vantora-cron-token',(select decrypted_secret from vault.decrypted_secrets where name='VANTORA_CRON_TOKEN')),
      body := '{"theme":"growth"}'::jsonb
    );
  $job$
);