alter table public.listings add column if not exists image_url text;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.listings'::regclass
      and conname = 'listings_image_url_https_check'
  ) then
    alter table public.listings
      add constraint listings_image_url_https_check
      check (image_url is null or image_url ~ '^https://[^[:space:]]+$');
  end if;
end $$;
