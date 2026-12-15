alter table public.store_connections
  add column if not exists default_currency char(3) not null default 'NGN',
  add column if not exists target_market text not null default 'Global';
