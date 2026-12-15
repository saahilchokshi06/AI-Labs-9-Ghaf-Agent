CREATE TABLE public.handover_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 time timestamptz NOT NULL DEFAULT now(),
 customer_id text NOT NULL CHECK (customer_id IN ('CU-00442','CU-00435','CU-01441','CU-00436')),
 document_code text,
 user_words text NOT NULL,
 app_checked text NOT NULL,
 app_told_user text NOT NULL CHECK (app_told_user IN ('A person will review it.','سيراجعه شخص.')),
 event_key uuid NOT NULL UNIQUE,
 event_source text NOT NULL CHECK (event_source IN ('chat','page','document'))
);
GRANT SELECT, INSERT ON public.handover_log TO service_role;
REVOKE ALL ON public.handover_log FROM PUBLIC, anon, authenticated;
ALTER TABLE public.handover_log ENABLE ROW LEVEL SECURITY;
COMMENT ON COLUMN public.handover_log.user_words IS 'Exact safe fixed phrases only; unstructured text is withheld for privacy, never a transcript.';
ALTER TABLE public.document_check_log ADD COLUMN response_language text NOT NULL DEFAULT 'en' CHECK (response_language IN ('en','ar'));
CREATE FUNCTION public.log_document_handover() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.outcome = 'person' THEN
  INSERT INTO public.handover_log(customer_id, document_code, user_words, app_checked, app_told_user, event_key, event_source)
  VALUES (NEW.customer_id, NEW.document_code, '[Structured document check; no free-text message]',
   'Doc07 s3; document_rules; requested document membership verified; evaluated on ' || NEW.evaluated_on::text || '; rule failed: ' || CASE NEW.rule_failed WHEN 'not_sure' THEN 'not_sure' WHEN 'future_date' THEN 'future_date' WHEN 'unknown_rule' THEN 'unknown_rule' ELSE 'person_review' END,
   CASE WHEN NEW.response_language = 'ar' THEN 'سيراجعه شخص.' ELSE 'A person will review it.' END,
   NEW.submission_key, 'document');
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.log_document_handover() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_document_handover() TO service_role;
CREATE TRIGGER document_check_handover AFTER INSERT ON public.document_check_log FOR EACH ROW EXECUTE FUNCTION public.log_document_handover();