ALTER TABLE public.handover_log
  ADD COLUMN IF NOT EXISTS is_exception boolean NOT NULL DEFAULT false;

CREATE SEQUENCE IF NOT EXISTS public.ticket_code_seq START 1001;
REVOKE ALL ON SEQUENCE public.ticket_code_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.ticket_code_seq TO service_role;

CREATE TABLE public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text NOT NULL UNIQUE,
  customer_id text NOT NULL CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  document_code text,
  ticket_type text NOT NULL CHECK (ticket_type IN ('document_check', 'person_review', 'exception')),
  status text NOT NULL CHECK (status IN ('new', 'in_progress', 'waiting_on_customer', 'awaiting_compliance', 'awaiting_senior', 'returned', 'closed')),
  possible_alteration boolean NOT NULL DEFAULT false,
  assigned_to text,
  taken_by text,
  decided_by text,
  decided_at timestamptz,
  checks jsonb NOT NULL DEFAULT '{"right_type":false,"readable":false,"valid_and_current":false,"matches_application":false,"language":false}'::jsonb,
  origin text NOT NULL CHECK (origin IN ('event', 'seed')),
  source_event_key text UNIQUE,
  registered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.tickets FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.tickets TO service_role;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ticket_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  ticket_code text NOT NULL,
  actor_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('system', 'service_officer', 'compliance_officer', 'senior_compliance_officer')),
  action text NOT NULL,
  from_status text,
  to_status text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.ticket_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ticket_history TO service_role;
ALTER TABLE public.ticket_history ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.customer_reviews (
  customer_id text PRIMARY KEY CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_by text,
  closed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.customer_reviews FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.customer_reviews TO service_role;
ALTER TABLE public.customer_reviews ENABLE ROW LEVEL SECURITY;

INSERT INTO public.customer_reviews (customer_id, status)
VALUES ('CU-00442', 'open'), ('CU-00435', 'open'), ('CU-01441', 'open'), ('CU-00436', 'open')
ON CONFLICT (customer_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_ticket_from_document_check()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_ticket_id uuid;
BEGIN
  IF NEW.outcome <> 'passed' THEN
    RETURN NEW;
  END IF;

  v_code := 'TK-' || nextval('public.ticket_code_seq')::text;

  INSERT INTO public.tickets (
    ticket_code, customer_id, document_code, ticket_type, status, origin, source_event_key, registered_at
  )
  VALUES (
    v_code, NEW.customer_id, NEW.document_code, 'document_check', 'new', 'event', 'doc:' || NEW.submission_key::text, NEW.time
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

DROP TRIGGER IF EXISTS trg_ticket_from_document_check ON public.document_check_log;
CREATE TRIGGER trg_ticket_from_document_check
  AFTER INSERT ON public.document_check_log
  FOR EACH ROW
  EXECUTE FUNCTION public.create_ticket_from_document_check();

CREATE OR REPLACE FUNCTION public.create_ticket_from_handover()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_ticket_id uuid;
  v_type text;
  v_status text;
  v_detail text;
BEGIN
  IF NEW.is_exception THEN
    v_type := 'exception';
    v_status := 'awaiting_senior';
    v_detail := 'Exception or more-time request; Doc07 s7';
  ELSE
    v_type := 'person_review';
    v_status := 'new';
    v_detail := 'Handover to person; Doc07 s7';
  END IF;

  v_code := 'TK-' || nextval('public.ticket_code_seq')::text;

  INSERT INTO public.tickets (
    ticket_code, customer_id, document_code, ticket_type, status, origin, source_event_key, registered_at
  )
  VALUES (
    v_code, NEW.customer_id, NEW.document_code, v_type, v_status, 'event', 'handover:' || NEW.event_key::text, NEW.time
  )
  ON CONFLICT (source_event_key) DO NOTHING
  RETURNING id INTO v_ticket_id;

  IF v_ticket_id IS NOT NULL THEN
    INSERT INTO public.ticket_history (ticket_id, ticket_code, actor_id, actor_role, action, from_status, to_status, detail, created_at)
    VALUES (v_ticket_id, v_code, 'SYSTEM', 'system', 'created', NULL, v_status, v_detail, NEW.time);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.create_ticket_from_handover() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_ticket_from_handover ON public.handover_log;
CREATE TRIGGER trg_ticket_from_handover
  AFTER INSERT ON public.handover_log
  FOR EACH ROW
  EXECUTE FUNCTION public.create_ticket_from_handover();

-- Idempotent seeded demo tickets across every role and status
WITH seeded AS (
  INSERT INTO public.tickets (
    ticket_code, customer_id, document_code, ticket_type, status, possible_alteration,
    assigned_to, taken_by, decided_by, decided_at, checks, origin, source_event_key, registered_at
  )
  VALUES
    ('TK-0001', 'CU-00436', 'IDS', 'document_check', 'new', false,
      NULL, NULL, NULL, NULL,
      '{"right_type":false,"readable":false,"valid_and_current":false,"matches_application":false,"language":false}'::jsonb,
      'seed', 'seed:TK-0001', now() - interval '6 days'),
    ('TK-0002', 'CU-00435', 'ADR', 'document_check', 'in_progress', false,
      'SO-01', 'SO-01', NULL, NULL,
      '{"right_type":true,"readable":true,"valid_and_current":false,"matches_application":false,"language":true}'::jsonb,
      'seed', 'seed:TK-0002', now() - interval '5 days'),
    ('TK-0003', 'CU-00436', 'RES', 'document_check', 'waiting_on_customer', false,
      'SO-01', 'SO-01', NULL, NULL,
      '{"right_type":true,"readable":false,"valid_and_current":false,"matches_application":false,"language":true}'::jsonb,
      'seed', 'seed:TK-0003', now() - interval '4 days'),
    ('TK-0004', 'CU-01441', 'ADR', 'document_check', 'awaiting_compliance', false,
      'SO-01', 'SO-01', NULL, NULL,
      '{"right_type":true,"readable":true,"valid_and_current":true,"matches_application":true,"language":true}'::jsonb,
      'seed', 'seed:TK-0004', now() - interval '7 days'),
    ('TK-0005', 'CU-00436', 'ADR', 'person_review', 'awaiting_compliance', true,
      'SO-01', 'SO-01', NULL, NULL,
      '{"right_type":true,"readable":true,"valid_and_current":false,"matches_application":false,"language":true}'::jsonb,
      'seed', 'seed:TK-0005', now() - interval '3 days'),
    ('TK-0006', 'CU-01441', NULL, 'exception', 'awaiting_senior', false,
      NULL, NULL, NULL, NULL,
      '{"right_type":false,"readable":false,"valid_and_current":false,"matches_application":false,"language":false}'::jsonb,
      'seed', 'seed:TK-0006', now() - interval '8 days'),
    ('TK-0007', 'CU-00435', NULL, 'exception', 'awaiting_senior', false,
      NULL, NULL, NULL, NULL,
      '{"right_type":false,"readable":false,"valid_and_current":false,"matches_application":false,"language":false}'::jsonb,
      'seed', 'seed:TK-0007', now() - interval '2 days'),
    ('TK-0008', 'CU-00442', 'TL', 'document_check', 'closed', false,
      'SO-01', 'SO-01', 'CO-01', now() - interval '1 day',
      '{"right_type":true,"readable":true,"valid_and_current":true,"matches_application":true,"language":true}'::jsonb,
      'seed', 'seed:TK-0008', now() - interval '9 days'),
    ('TK-0009', 'CU-00442', NULL, 'exception', 'closed', false,
      NULL, NULL, 'SCO-01', now() - interval '2 days',
      '{"right_type":false,"readable":false,"valid_and_current":false,"matches_application":false,"language":false}'::jsonb,
      'seed', 'seed:TK-0009', now() - interval '10 days')
  ON CONFLICT (source_event_key) DO NOTHING
  RETURNING id, ticket_code, status, registered_at
)
INSERT INTO public.ticket_history (ticket_id, ticket_code, actor_id, actor_role, action, from_status, to_status, detail, created_at)
SELECT id, ticket_code, 'SYSTEM', 'system', 'created', NULL, status, 'Seeded demo ticket', registered_at
FROM seeded;