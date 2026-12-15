DROP POLICY IF EXISTS "Sellers can report sales for their matches" ON public.sale_reports;

CREATE POLICY "Sellers can report sales for their matches"
ON public.sale_reports
FOR INSERT
TO authenticated
WITH CHECK (
  seller_id = (SELECT auth.uid())
  AND status = 'seller_reported'
  AND EXISTS (
    SELECT 1
    FROM public.matches AS m
    WHERE m.id = sale_reports.match_id
      AND m.listing_id = sale_reports.listing_id
      AND m.seller_id = sale_reports.seller_id
      AND m.buyer_id = sale_reports.buyer_id
  )
);
