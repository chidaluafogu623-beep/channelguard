alter table public.store_connection_states
  add column if not exists default_currency char(3) not null default 'NGN',
  add column if not exists target_market text not null default 'Global';

drop function if exists public.consume_store_connection_state(text, text);

create function public.consume_store_connection_state(
  p_state_hash text,
  p_provider text
)
returns table (
  user_id uuid,
  store_url text,
  default_currency char(3),
  target_market text
)
language plpgsql
security definer
set search_path = public
as $function$
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'service role required';
  end if;

  return query
    update public.store_connection_states s
    set consumed_at = now()
    where s.state_hash = p_state_hash
      and s.provider = p_provider
      and s.consumed_at is null
      and s.expires_at > now()
    returning s.user_id, s.store_url, s.default_currency, s.target_market;
end;
$function$;

revoke all on function public.consume_store_connection_state(text, text) from public, anon, authenticated;
grant execute on function public.consume_store_connection_state(text, text) to service_role;
