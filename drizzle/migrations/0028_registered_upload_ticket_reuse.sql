ALTER TABLE public.tickets ADD COLUMN merged_into uuid REFERENCES public.tickets(id);
CREATE INDEX tickets_merged_into_idx ON public.tickets(merged_into);
COMMENT ON COLUMN public.tickets.merged_into IS 'App-owned alias to canonical ticket; exclude aliases from queues and metrics';
ALTER TABLE public.ticket_history ADD COLUMN source_submission_key uuid;
CREATE UNIQUE INDEX ticket_upload_history_once ON public.ticket_history(ticket_id,source_submission_key) WHERE source_submission_key IS NOT NULL;
CREATE OR REPLACE FUNCTION public.create_ticket_from_document_check() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE existing public.tickets; tid uuid; code text;
BEGIN
 IF NEW.outcome<>'passed' THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(NEW.customer_id||':'||NEW.document_code));
 SELECT * INTO existing FROM tickets WHERE customer_id=NEW.customer_id AND document_code=NEW.document_code AND ticket_type='document_check' AND status<>'closed' AND merged_into IS NULL ORDER BY registered_at,id LIMIT 1 FOR UPDATE;
 -- Existing tickets follow registered files, not a check that may never upload.
 IF FOUND THEN RETURN NEW; END IF;
 code:='TK-'||nextval('public.ticket_code_seq')::text;
 INSERT INTO tickets(ticket_code,customer_id,document_code,ticket_type,status,origin,source_event_key,registered_at,current_submission_key) VALUES(code,NEW.customer_id,NEW.document_code,'document_check','new','event','doc:'||NEW.submission_key::text,NEW.time,NEW.submission_key) ON CONFLICT(source_event_key) DO NOTHING RETURNING id INTO tid;
 IF tid IS NOT NULL THEN INSERT INTO ticket_history(ticket_id,ticket_code,actor_id,actor_role,action,to_status,detail,created_at) VALUES(tid,code,'SYSTEM','system','created','new','Document passed automated checks; Doc07 s3',NEW.time); END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.register_document_ticket(p_upload uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u public.document_uploads; t public.tickets; c public.document_check_log; tid uuid; code text; next_status text; newest uuid;
BEGIN
 SELECT * INTO u FROM document_uploads WHERE id=p_upload;
 IF NOT FOUND OR u.submission_key IS NULL THEN RAISE EXCEPTION 'Registered checked file required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(u.customer_id||':'||u.document_code));
 SELECT * INTO c FROM document_check_log WHERE submission_key=u.submission_key AND customer_id=u.customer_id AND document_code=u.document_code;
 IF NOT FOUND THEN RAISE EXCEPTION 'Checked file required'; END IF;
 SELECT * INTO t FROM tickets WHERE customer_id=u.customer_id AND document_code=u.document_code AND ticket_type='document_check' AND status<>'closed' AND merged_into IS NULL ORDER BY registered_at,id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN
 SELECT * INTO t FROM tickets WHERE customer_id=u.customer_id AND document_code=u.document_code AND merged_into IS NULL AND (current_submission_key=u.submission_key OR source_event_key IN('doc:'||u.submission_key::text,'handover:'||u.submission_key::text)) ORDER BY registered_at,id LIMIT 1 FOR UPDATE;
 END IF;
 IF t.id IS NULL THEN
 code:='TK-'||nextval('public.ticket_code_seq')::text;
 INSERT INTO tickets(ticket_code,customer_id,document_code,ticket_type,status,origin,source_event_key,current_submission_key,registered_at) VALUES(code,u.customer_id,u.document_code,'document_check','new','event','doc:'||u.submission_key::text,u.submission_key,u.uploaded_at) RETURNING id INTO tid;
 INSERT INTO ticket_history(ticket_id,ticket_code,actor_id,actor_role,action,to_status,detail,created_at) VALUES(tid,code,'SYSTEM','system','created','new','Customer sent a document; Doc07 s3',u.uploaded_at);
 RETURN tid;
 END IF;
 SELECT submission_key INTO newest FROM document_uploads WHERE customer_id=u.customer_id AND document_code=u.document_code ORDER BY uploaded_at DESC,id DESC LIMIT 1;
 -- Retried older files cannot move the canonical pointer backwards.
 IF newest IS DISTINCT FROM u.submission_key THEN RETURN t.id; END IF;
 IF t.current_submission_key=u.submission_key THEN RETURN t.id; END IF;
 IF EXISTS(SELECT 1 FROM ticket_history WHERE ticket_id=t.id AND source_submission_key=u.submission_key) THEN RETURN t.id; END IF;
 next_status:=CASE WHEN t.assigned_to IS NULL THEN 'new' ELSE 'in_progress' END;
 UPDATE tickets SET current_submission_key=u.submission_key,status=next_status,checks='{}'::jsonb,decided_by=NULL,decided_at=NULL,updated_at=u.uploaded_at WHERE id=t.id;
 INSERT INTO ticket_history(ticket_id,ticket_code,actor_id,actor_role,action,from_status,to_status,detail,created_at,source_submission_key) VALUES(t.id,t.ticket_code,'SYSTEM','system','customer_sent_again',t.status,next_status,'Customer sent it again',u.uploaded_at,u.submission_key) ON CONFLICT DO NOTHING;
 RETURN t.id;
END $$;
REVOKE ALL ON FUNCTION public.register_document_ticket(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_document_ticket(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.register_upload_ticket_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NEW.submission_key IS NOT NULL THEN PERFORM public.register_document_ticket(NEW.id); END IF; RETURN NEW; END $$;
CREATE TRIGGER register_upload_ticket AFTER INSERT ON public.document_uploads FOR EACH ROW EXECUTE FUNCTION public.register_upload_ticket_trigger();

CREATE OR REPLACE FUNCTION public.ensure_shared_upload_ticket(p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid; BEGIN
 SELECT id INTO uid FROM document_uploads WHERE submission_key=p_key;
 IF uid IS NULL THEN RAISE EXCEPTION 'Registered checked file required'; END IF;
 RETURN public.register_document_ticket(uid);
END $$;

DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.get_staff_insights(date,date,text,text)'::regprocedure);
 definition:=replace(definition,'FROM tickets t WHERE (p_document','FROM tickets t WHERE t.merged_into IS NULL AND (p_document');
 EXECUTE definition;
END $$;
