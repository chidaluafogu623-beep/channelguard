-- Add covering indexes for the remaining store-connection foreign keys.
create index if not exists store_connection_states_user_id_idx
  on public.store_connection_states (user_id);
create index if not exists store_connections_credential_secret_id_idx
  on public.store_connections (credential_secret_id);
create index if not exists store_product_links_listing_id_idx
  on public.store_product_links (listing_id);
create index if not exists store_product_links_user_id_idx
  on public.store_product_links (user_id);
