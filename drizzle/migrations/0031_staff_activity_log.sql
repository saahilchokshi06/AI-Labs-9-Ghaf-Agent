CREATE TABLE public.activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  user_email text NOT NULL,
  role text NOT NULL,
  action text NOT NULL,
  inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_summary text NOT NULL DEFAULT '',
  ticket_code text,
  customer_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.activity_log IS 'App-owned, append-only staff audit log. Server writes only; rows can never be updated or deleted.';
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activity_log FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.activity_log FROM service_role;
GRANT SELECT, INSERT ON public.activity_log TO service_role;
CREATE INDEX activity_log_created_idx ON public.activity_log (created_at DESC);
CREATE INDEX activity_log_user_created_idx ON public.activity_log (user_email, created_at DESC);

CREATE OR REPLACE FUNCTION public.activity_log_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'activity_log rows cannot be changed or deleted';
END $$;
CREATE TRIGGER activity_log_no_update BEFORE UPDATE OR DELETE ON public.activity_log
  FOR EACH ROW EXECUTE FUNCTION public.activity_log_immutable();
CREATE TRIGGER activity_log_no_truncate BEFORE TRUNCATE ON public.activity_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.activity_log_immutable();