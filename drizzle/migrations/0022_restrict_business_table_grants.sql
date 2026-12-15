REVOKE ALL ON public.business_profiles FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_profiles TO authenticated;
GRANT ALL ON public.business_profiles TO service_role;
REVOKE ALL ON public.business_activity_log FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.business_activity_log TO service_role;