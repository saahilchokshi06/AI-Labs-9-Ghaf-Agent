ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS current_submission_key uuid;
CREATE INDEX IF NOT EXISTS tickets_current_submission_key_idx ON public.tickets (current_submission_key);
CREATE INDEX IF NOT EXISTS tickets_customer_document_idx ON public.tickets (customer_id, document_code);

ALTER TABLE public.ticket_history
  ADD COLUMN IF NOT EXISTS outcome text,
  ADD COLUMN IF NOT EXISTS reason_key text,
  ADD COLUMN IF NOT EXISTS customer_message text,
  ADD COLUMN IF NOT EXISTS internal_note text;
COMMENT ON COLUMN public.ticket_history.internal_note IS 'Staff only; never shown to the customer.';

CREATE TABLE public.ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  customer_id text NOT NULL CHECK (customer_id ~ '^CU-[0-9]{5}$'),
  document_code text,
  reason_key text NOT NULL,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ar')),
  sent_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX ticket_messages_customer_idx ON public.ticket_messages (customer_id) WHERE resolved_at IS NULL;
REVOKE ALL ON public.ticket_messages FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ticket_messages TO service_role;
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.create_ticket_from_document_check()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_ticket_id uuid;
  v_reopen record;
  v_status text;
BEGIN
  IF NEW.outcome <> 'passed' THEN
    RETURN NEW;
  END IF;

  -- A new file after "Ask the customer for a new file" reopens the same ticket.
  SELECT id, ticket_code, status, assigned_to INTO v_reopen
  FROM public.tickets
  WHERE customer_id = NEW.customer_id AND document_code = NEW.document_code
    AND status = 'waiting_on_customer' AND ticket_type = 'document_check'
  ORDER BY updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_reopen.id IS NOT NULL THEN
    v_status := CASE WHEN v_reopen.assigned_to IS NULL THEN 'new' ELSE 'in_progress' END;
    UPDATE public.tickets
      SET status = v_status, current_submission_key = NEW.submission_key, updated_at = NEW.time
      WHERE id = v_reopen.id;
    UPDATE public.ticket_messages SET resolved_at = NEW.time
      WHERE ticket_id = v_reopen.id AND resolved_at IS NULL;
    INSERT INTO public.ticket_history (ticket_id, ticket_code, actor_id, actor_role, action, from_status, to_status, detail, created_at)
    VALUES (v_reopen.id, v_reopen.ticket_code, 'SYSTEM', 'system', 'new_file_received', 'waiting_on_customer', v_status,
      'Received, waiting check; Doc07 s3', NEW.time);
    RETURN NEW;
  END IF;

  v_code := 'TK-' || nextval('public.ticket_code_seq')::text;

  INSERT INTO public.tickets (
    ticket_code, customer_id, document_code, ticket_type, status, origin, source_event_key, registered_at, current_submission_key
  )
  VALUES (
    v_code, NEW.customer_id, NEW.document_code, 'document_check', 'new', 'event', 'doc:' || NEW.submission_key::text, NEW.time, NEW.submission_key
  )
  ON CONFLICT (source_event_key) DO NOTHING
  RETURNING id INTO v_ticket_id;

  IF v_ticket_id IS NOT NULL THEN
    INSERT INTO public.ticket_history (ticket_id, ticket_code, actor_id, actor_role, action, from_status, to_status, detail, created_at)
    VALUES (v_ticket_id, v_code, 'SYSTEM', 'system', 'created', NULL, 'new', 'Document passed automated checks; Doc07 s3', NEW.time);
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.create_ticket_from_document_check() FROM PUBLIC, anon, authenticated;

UPDATE public.tickets
  SET current_submission_key = substring(source_event_key from 5)::uuid
  WHERE current_submission_key IS NULL AND source_event_key ~ '^doc:[0-9a-f-]{36}$';