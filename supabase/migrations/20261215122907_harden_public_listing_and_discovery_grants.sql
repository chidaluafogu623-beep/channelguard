REVOKE ALL PRIVILEGES ON TABLE public.listings FROM anon;
GRANT SELECT ON TABLE public.listings TO anon;
REVOKE ALL PRIVILEGES ON TABLE public.listings FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.listings TO authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.discovery_sponsored_campaigns FROM anon;
GRANT SELECT ON TABLE public.discovery_sponsored_campaigns TO anon;
REVOKE ALL PRIVILEGES ON TABLE public.discovery_sponsored_campaigns FROM authenticated;
GRANT SELECT ON TABLE public.discovery_sponsored_campaigns TO authenticated;
