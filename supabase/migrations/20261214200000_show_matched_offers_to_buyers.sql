
drop policy if exists "Published listings are public" on public.listings;
drop policy if exists "Platform admins read campaign offer details" on public.listings;
create policy "Published, owned, matched and admin listings are visible"
  on public.listings
  for select
  to anon, authenticated
  using (
    status = 'published'
    or (select auth.uid()) = seller_id
    or ((select auth.uid()) is not null and public.is_platform_admin())
    or exists (
      select 1 from public.matches m
      where m.listing_id = listings.id
        and m.buyer_id = (select auth.uid())
    )
  );
