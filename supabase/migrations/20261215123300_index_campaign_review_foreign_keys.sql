CREATE INDEX IF NOT EXISTS campaign_review_events_reviewer_id_idx ON public.campaign_review_events (reviewer_id);
CREATE INDEX IF NOT EXISTS campaign_review_events_seller_id_idx ON public.campaign_review_events (seller_id);
CREATE INDEX IF NOT EXISTS campaign_reviewers_granted_by_idx ON public.campaign_reviewers (granted_by);
