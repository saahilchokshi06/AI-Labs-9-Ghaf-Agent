CREATE TABLE public.document_check_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 time timestamptz NOT NULL DEFAULT now(),
 customer_id text NOT NULL,
 document_code text NOT NULL,
 outcome text NOT NULL CHECK (outcome IN ('person', 'fix', 'passed')),
 rule_failed text,
 evaluated_on date NOT NULL,
 cutoff_date date,
 submission_key uuid NOT NULL UNIQUE,
 fingerprint text NOT NULL
);
GRANT ALL ON public.document_check_log TO service_role;
ALTER TABLE public.document_check_log ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.document_check_log IS 'App-owned demo outcomes computed and written server-side; no file contents, filenames or raw answers. No direct browser access.';