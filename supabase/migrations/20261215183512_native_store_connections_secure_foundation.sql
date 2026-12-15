-- Native store-connection metadata and Vault-backed credential storage.
create table if not exists public.store_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('shopify','woocommerce','selar','custom')),
  store_url text not null,
  store_name text,
  external_store_id text,
  credential_secret_id uuid references vault.secrets(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','connected','syncing','error','disconnected')),
  sync_mode text not null default 'catalogue' check (sync_mode in ('catalogue','webhooks','manual')),
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider, store_url)
);
create index if not exists store_connections_user_idx on public.store_connections(user_id, created_at desc);
alter table public.store_connections enable row level security;
create policy "Users can read their own store connections" on public.store_connections for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.store_connections from anon, authenticated;
grant select on public.store_connections to authenticated;
grant all on public.store_connections to service_role;

create table if not exists public.store_connection_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('shopify','woocommerce')),
  store_url text not null,
  state_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.store_connection_states enable row level security;
revoke all on public.store_connection_states from anon, authenticated;
grant all on public.store_connection_states to service_role;

create table if not exists public.store_product_links (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.store_connections(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  external_product_id text not null,
  listing_id uuid references public.listings(id) on delete set null,
  external_updated_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(connection_id, external_product_id)
);
alter table public.store_product_links enable row level security;
create policy "Users can read their own store product links" on public.store_product_links for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.store_product_links from anon, authenticated;
grant select on public.store_product_links to authenticated;
grant all on public.store_product_links to service_role;

create or replace function public.create_store_connection_secure(
  p_user_id uuid, p_provider text, p_store_url text, p_store_name text,
  p_external_store_id text, p_secret text, p_sync_mode text default 'catalogue'
) returns uuid
language plpgsql security definer set search_path = public, vault
as $$
declare v_secret_id uuid; v_connection_id uuid;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then raise exception 'service role required'; end if;
  if p_secret is null or length(p_secret) < 8 then raise exception 'invalid credential payload'; end if;
  v_secret_id := vault.create_secret(p_secret, 'vantora-store-' || p_provider || '-' || p_user_id::text, 'Encrypted store credentials for VANTORA');
  insert into public.store_connections(user_id,provider,store_url,store_name,external_store_id,credential_secret_id,status,sync_mode)
  values(p_user_id,p_provider,p_store_url,p_store_name,p_external_store_id,v_secret_id,'connected',p_sync_mode)
  on conflict(user_id,provider,store_url) do update set
    store_name=excluded.store_name, external_store_id=excluded.external_store_id,
    credential_secret_id=excluded.credential_secret_id, status='connected',
    sync_mode=excluded.sync_mode, last_sync_error=null, updated_at=now()
  returning id into v_connection_id;
  return v_connection_id;
end;
$$;
revoke all on function public.create_store_connection_secure(uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.create_store_connection_secure(uuid,text,text,text,text,text,text) to service_role;

create or replace function public.read_store_connection_secret(p_connection_id uuid)
returns table(connection_id uuid,user_id uuid,provider text,store_url text,secret text)
language plpgsql security definer set search_path = public, vault
as $$
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then raise exception 'service role required'; end if;
  return query select c.id,c.user_id,c.provider,c.store_url,s.decrypted_secret
    from public.store_connections c
    join vault.decrypted_secrets s on s.id=c.credential_secret_id
    where c.id=p_connection_id and c.status='connected';
end;
$$;
revoke all on function public.read_store_connection_secret(uuid) from public, anon, authenticated;
grant execute on function public.read_store_connection_secret(uuid) to service_role;

create or replace function public.consume_store_connection_state(p_state_hash text,p_provider text)
returns table(user_id uuid,store_url text)
language plpgsql security definer set search_path = public
as $$
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then raise exception 'service role required'; end if;
  return query update public.store_connection_states s set consumed_at=now()
    where s.state_hash=p_state_hash and s.provider=p_provider
      and s.consumed_at is null and s.expires_at > now()
    returning s.user_id,s.store_url;
end;
$$;
revoke all on function public.consume_store_connection_state(text,text) from public, anon, authenticated;
grant execute on function public.consume_store_connection_state(text,text) to service_role;
