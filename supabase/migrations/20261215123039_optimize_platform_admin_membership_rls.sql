DROP POLICY IF EXISTS "Platform admins can read own membership" ON public.platform_admins;
CREATE POLICY "Platform admins can read own membership"
ON public.platform_admins
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));
