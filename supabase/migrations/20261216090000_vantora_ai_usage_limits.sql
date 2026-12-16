create schema if not exists private;

create table if not exists private.vantora_ai_daily_usage (
  usage_date date not null,
  user_id uuid,
  message_count integer not null default 0,
  last_request_at timestamptz
);

create unique index if not exists vantora_ai_daily_usage_user_day
  on private.vantora_ai_daily_usage (usage_date, user_id) where user_id is not null;

create unique index if not exists vantora_ai_daily_usage_platform_day
  on private.vantora_ai_daily_usage (usage_date) where user_id is null;

revoke all on schema private from public, anon, authenticated;
revoke all on private.vantora_ai_daily_usage from public, anon, authenticated;

create or replace function public.consume_vantora_ai_message()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_user_count integer := 0;
  v_platform_count integer := 0;
  v_last_request timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('vantora-ai-' || v_today::text, 0));

  select message_count, last_request_at
    into v_user_count, v_last_request
    from private.vantora_ai_daily_usage
    where usage_date = v_today and user_id = v_user_id
    for update;

  select message_count into v_platform_count
    from private.vantora_ai_daily_usage
    where usage_date = v_today and user_id is null
    for update;

  v_user_count := coalesce(v_user_count, 0);
  v_platform_count := coalesce(v_platform_count, 0);

  if v_user_count >= 5 then
    return jsonb_build_object('allowed', false, 'reason', 'user_daily_limit', 'user_remaining', 0, 'platform_remaining', greatest(50 - v_platform_count, 0));
  end if;

  if v_platform_count >= 50 then
    return jsonb_build_object('allowed', false, 'reason', 'platform_daily_limit', 'user_remaining', greatest(5 - v_user_count, 0), 'platform_remaining', 0);
  end if;

  if v_last_request is not null and v_last_request > now() - interval '10 seconds' then
    return jsonb_build_object('allowed', false, 'reason', 'cooldown', 'retry_after_seconds', greatest(1, ceil(extract(epoch from (v_last_request + interval '10 seconds' - now())))::integer), 'user_remaining', greatest(5 - v_user_count, 0), 'platform_remaining', greatest(50 - v_platform_count, 0));
  end if;

  insert into private.vantora_ai_daily_usage (usage_date, user_id, message_count, last_request_at)
    values (v_today, v_user_id, 1, now())
    on conflict (usage_date, user_id) where user_id is not null
    do update set message_count = private.vantora_ai_daily_usage.message_count + 1, last_request_at = now();

  insert into private.vantora_ai_daily_usage (usage_date, user_id, message_count)
    values (v_today, null, 1)
    on conflict (usage_date) where user_id is null
    do update set message_count = private.vantora_ai_daily_usage.message_count + 1;

  return jsonb_build_object('allowed', true, 'user_remaining', greatest(4 - v_user_count, 0), 'platform_remaining', greatest(49 - v_platform_count, 0));
end;
$$;

revoke all on function public.consume_vantora_ai_message() from public, anon;
grant execute on function public.consume_vantora_ai_message() to authenticated;
