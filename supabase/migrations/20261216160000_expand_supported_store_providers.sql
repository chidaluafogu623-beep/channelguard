alter table public.store_connections
  drop constraint if exists store_connections_provider_check;
alter table public.store_connections
  add constraint store_connections_provider_check
  check (provider = any (array[
    'shopify','woocommerce','selar','bigcommerce','wix',
    'squarespace','ecwid','magento','custom'
  ]::text[]));
