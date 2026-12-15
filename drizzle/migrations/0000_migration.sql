CREATE TABLE public.periodic_review (
  customer_id text NOT NULL,
  applicant_id text,
  business_type text,
  industry_risk text,
  review_due_date date,
  document_code text NOT NULL,
  document_type text,
  ghaf_holds_document text,
  held_document_received_date date,
  held_issue_date date,
  held_expiry_date date,
  held_still_valid_and_current_at_review text,
  why_not_valid_or_current text,
  on_ghaf_review_request_list text,
  source_file text NOT NULL DEFAULT 'periodic_review.csv',
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, document_code)
);
COMMENT ON TABLE public.periodic_review IS 'Imported, read-only copy of periodic_review.csv. Source columns are never edited by the app; source_file and imported_at are provenance.';
GRANT ALL ON public.periodic_review TO service_role;
ALTER TABLE public.periodic_review ENABLE ROW LEVEL SECURITY;
-- No policies and no anon/authenticated grants: the browser cannot read this table (industry_risk must never reach the screen). Reads go through a server function that selects only display columns.