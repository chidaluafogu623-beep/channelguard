DROP POLICY IF EXISTS "Published, owned, matched and admin listings are visible" ON public.listings;
DROP POLICY IF EXISTS "Public can view published listings" ON public.listings;
DROP POLICY IF EXISTS "Authenticated users can view relevant listings" ON public.listings;

CREATE POLICY "Public can view published listings"
ON public.listings FOR SELECT TO anon
USING (status = 'published');

CREATE POLICY "Authenticated users can view relevant listings"
ON public.listings FOR SELECT TO authenticated
USING (
  status = 'published'
  OR seller_id = (SELECT auth.uid())
  OR ((SELECT auth.uid()) IS NOT NULL AND public.is_platform_admin())
  OR EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.listing_id = listings.id
      AND m.buyer_id = (SELECT auth.uid())
  )
);

ALTER VIEW public.public_demand_board SET (security_invoker = true);
GRANT SELECT ON public.public_buyer_demand TO anon, authenticated;
GRANT SELECT ON public.public_demand_board TO anon, authenticated;
