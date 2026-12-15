CREATE OR REPLACE FUNCTION public.record_campaign_event(p_campaign_id uuid, p_event_type text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  c public.seller_campaigns%rowtype;
  v_cooldown interval;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to record campaign activity.';
  END IF;

  IF p_event_type IS NULL OR p_event_type NOT IN ('impression', 'click') THEN
    RAISE EXCEPTION 'Only impression and click events can be recorded from the browser. Qualified leads and purchases are recorded by verified platform workflows.';
  END IF;

  SELECT * INTO c
  FROM public.seller_campaigns
  WHERE id = p_campaign_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign not found.';
  END IF;

  IF c.seller_id = auth.uid() THEN
    RETURN false;
  END IF;

  IF c.status <> 'active'
    OR c.payment_status <> 'paid'
    OR c.approval_status <> 'approved'
    OR c.starts_at IS NULL
    OR c.ends_at IS NULL
    OR now() < c.starts_at
    OR now() > c.ends_at THEN
    RETURN false;
  END IF;

  v_cooldown := CASE WHEN p_event_type = 'impression'
    THEN interval '5 minutes'
    ELSE interval '15 seconds'
  END;

  IF EXISTS (
    SELECT 1
    FROM public.campaign_events e
    WHERE e.campaign_id = c.id
      AND e.actor_id = auth.uid()
      AND e.event_type = p_event_type
      AND e.created_at > now() - v_cooldown
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.campaign_events(campaign_id, listing_id, actor_id, event_type)
  VALUES (c.id, c.listing_id, auth.uid(), p_event_type);

  RETURN true;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_campaign_event(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_campaign_event(uuid, text) TO authenticated, service_role;
