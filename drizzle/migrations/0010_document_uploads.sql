CREATE TABLE public.document_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL CHECK (customer_id ~ '^CU-[0-9]{5}$'),
  document_code text NOT NULL CHECK (document_code ~ '^[A-Z]{2,3}$'),
  slot integer NOT NULL DEFAULT 1 CHECK (slot BETWEEN 1 AND 20),
  file_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  page_count integer,
  submission_key uuid UNIQUE,
  replaces_document_id uuid REFERENCES public.document_uploads(id),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.document_uploads IS 'App-owned upload metadata. Earlier versions are kept for staff and audit (replaces_document_id); customers see only the latest per document and slot.';
CREATE INDEX document_uploads_customer_idx ON public.document_uploads (customer_id, document_code, slot, uploaded_at DESC);
CREATE INDEX document_uploads_replaces_idx ON public.document_uploads (replaces_document_id);
GRANT SELECT ON public.document_uploads TO authenticated;
GRANT ALL ON public.document_uploads TO service_role;
ALTER TABLE public.document_uploads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers read own uploads, staff read all" ON public.document_uploads FOR SELECT TO authenticated
  USING (customer_id = (select public.my_account_id()) OR (select public.is_staff((select auth.uid()))));

CREATE POLICY "Customers add files to own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'customer-documents' AND (storage.foldername(name))[1] = (select public.my_account_id()));