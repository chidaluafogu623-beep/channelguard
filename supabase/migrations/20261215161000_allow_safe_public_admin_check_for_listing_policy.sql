-- The public listings SELECT policy calls this helper for both anon and signed-in visitors.
-- It returns false for anon because auth.uid() is null; keep the helper callable so public browsing works.
grant execute on function public.is_platform_admin() to anon;
