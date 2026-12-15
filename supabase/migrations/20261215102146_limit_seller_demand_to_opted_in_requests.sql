-- Sellers may discover only buyer requests that the buyer explicitly opted into sharing.
-- Full request details remain hidden until the seller creates a match.
CREATE OR REPLACE FUNCTION public.find_buyer_demand_matches(p_listing_id uuid)
RETURNS TABLE(
  buyer_request_id uuid,
  buyer_id uuid,
  title text,
  details text,
  category text,
  budget_min numeric,
  budget_max numeric,
  currency character,
  market text,
  urgency text,
  created_at timestamptz,
  match_reason text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_seller_id uuid := auth.uid();
  v_listing public.listings%rowtype;
BEGIN
  IF v_seller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_listing
  FROM public.listings
  WHERE id = p_listing_id
    AND seller_id = v_seller_id
    AND status = 'published';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Published offer not found for this seller';
  END IF;

  RETURN QUERY
  SELECT
    br.id,
    br.buyer_id,
    br.title,
    ''::text AS details,
    br.category,
    br.budget_min,
    br.budget_max,
    br.currency,
    br.market,
    br.urgency,
    br.created_at,
    CASE
      WHEN lower(trim(coalesce(br.market, ''))) = lower(trim(coalesce(v_listing.target_market, '')))
        THEN 'Category, market and budget fit'
      WHEN br.market IS NULL OR trim(br.market) = ''
        OR v_listing.target_market IS NULL OR trim(v_listing.target_market) = ''
        OR lower(trim(v_listing.target_market)) = 'global'
        THEN 'Category and budget fit; market not restricted'
      ELSE 'Category and budget fit'
    END
  FROM public.buyer_requests br
  WHERE br.status = 'open'
    AND br.publicly_discoverable IS TRUE
    AND br.buyer_id <> v_seller_id
    AND lower(trim(br.category)) = lower(trim(v_listing.category))
    AND (
      br.market IS NULL OR trim(br.market) = ''
      OR v_listing.target_market IS NULL OR trim(v_listing.target_market) = ''
      OR lower(trim(v_listing.target_market)) = 'global'
      OR lower(trim(br.market)) = lower(trim(v_listing.target_market))
    )
    AND (
      br.currency IS NULL OR trim(br.currency) = ''
      OR v_listing.currency IS NULL OR trim(v_listing.currency) = ''
      OR upper(trim(br.currency)) = upper(trim(v_listing.currency))
    )
    AND (br.budget_max IS NULL OR v_listing.price IS NULL OR br.budget_max >= v_listing.price)
    AND NOT EXISTS (
      SELECT 1
      FROM public.matches m
      WHERE m.buyer_request_id = br.id
        AND m.listing_id = v_listing.id
        AND m.status <> 'dismissed'
    )
  ORDER BY
    CASE
      WHEN br.market IS NOT NULL
        AND lower(trim(coalesce(v_listing.target_market, ''))) = lower(trim(br.market))
      THEN 0 ELSE 1
    END,
    br.created_at DESC
  LIMIT 30;
END;
$function$;

DROP POLICY IF EXISTS "Buyer or seller can create valid match" ON public.matches;
CREATE POLICY "Buyer or seller can create valid match"
ON public.matches
FOR INSERT
TO authenticated
WITH CHECK (
  (
    auth.uid() = buyer_id
    AND EXISTS (
      SELECT 1 FROM public.buyer_requests br
      WHERE br.id = matches.buyer_request_id
        AND br.buyer_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = matches.listing_id
        AND l.seller_id = matches.seller_id
        AND l.status = 'published'
    )
  )
  OR
  (
    auth.uid() = seller_id
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = matches.listing_id
        AND l.seller_id = auth.uid()
        AND l.status = 'published'
    )
    AND EXISTS (
      SELECT 1 FROM public.buyer_requests br
      WHERE br.id = matches.buyer_request_id
        AND br.buyer_id = matches.buyer_id
        AND br.status = 'open'
        AND br.publicly_discoverable IS TRUE
    )
  )
);
