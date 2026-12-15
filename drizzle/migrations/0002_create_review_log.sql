CREATE TABLE public.review_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  logged_at timestamptz NOT NULL DEFAULT now(),
  customer_id text NOT NULL,
  reused_codes text[] NOT NULL DEFAULT '{}',
  asked_codes text[] NOT NULL DEFAULT '{}'
);
GRANT ALL ON public.review_log TO service_role;
ALTER TABLE public.review_log ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.review_log IS 'App-owned log of each review-prep run; written by getReviewRows only';