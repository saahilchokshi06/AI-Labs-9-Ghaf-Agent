CREATE TABLE public.ai_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_account_id text NOT NULL,
  role text NOT NULL,
  customer_id text,
  question text NOT NULL,
  answer text NOT NULL,
  answer_kind text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  model text,
  time timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ai_activity_log IS 'App-owned, server-only log of staff Ask the AI answers.';
ALTER TABLE public.ai_activity_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_activity_log FROM anon, authenticated;
GRANT SELECT, INSERT ON public.ai_activity_log TO service_role;
CREATE INDEX ai_activity_log_time_idx ON public.ai_activity_log (time DESC);