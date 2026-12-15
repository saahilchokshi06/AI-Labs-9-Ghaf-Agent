REVOKE ALL ON TABLE public.document_check_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.document_check_log TO service_role;