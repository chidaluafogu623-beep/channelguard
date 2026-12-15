-- Ensure the public sponsored-discovery view enforces caller privileges and RLS.
alter view public.discovery_sponsored_campaigns set (security_invoker = true);
