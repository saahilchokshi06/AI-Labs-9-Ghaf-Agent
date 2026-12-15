ALTER TABLE public.blocked_request_log ADD COLUMN user_id uuid;
ALTER TABLE public.document_uploads ADD COLUMN source_upload_id uuid REFERENCES public.document_uploads(id);
CREATE INDEX document_uploads_source_idx ON public.document_uploads(source_upload_id);
COMMENT ON COLUMN public.document_uploads.source_upload_id IS 'App-owned verified source of an Also send to copy; null means not recorded';
CREATE OR REPLACE FUNCTION public.propose_document_setup_logged(p_id uuid,p_kind text,p_code text,p_customer text,p_base integer,p_changes jsonb,p_reason text,p_en text,p_ar text,p_source text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid; v_role text;
BEGIN
 IF EXISTS(SELECT 1 FROM blocked_request_log WHERE attempt_key=p_id AND (user_id IS DISTINCT FROM auth.uid() OR customer_id IS DISTINCT FROM p_customer OR document_code<>p_code OR stage<>'proposal')) THEN RAISE EXCEPTION 'Invalid attempt retry'; END IF;
 BEGIN
 v_id:=public.propose_document_setup(p_id,p_kind,p_code,p_customer,p_base,p_changes,p_reason,p_en,p_ar,p_source);
 EXCEPTION WHEN raise_exception THEN
 IF SQLERRM<>'We hold a valid copy. Doc07 s6: we use it again.' THEN RAISE; END IF;
 SELECT role::text INTO v_role FROM user_roles WHERE user_id=auth.uid() AND role IN ('compliance_officer','senior_compliance_officer') LIMIT 1;
 IF v_role IS NULL OR p_kind<>'extra' OR NOT public.setup_held_valid(p_customer,p_code) THEN RAISE; END IF;
 INSERT INTO blocked_request_log(attempt_key,customer_id,document_code,actor_role,stage,user_id) VALUES(p_id,p_customer,p_code,v_role,'proposal',auth.uid()) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('blocked',true);
 END;
 RETURN jsonb_build_object('blocked',false,'id',v_id);
END $$;

CREATE OR REPLACE FUNCTION public.decide_document_setup_logged(p_batch uuid,p_ids uuid[],p_decision text,p_reason text,p_mode text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE effective timestamptz; p public.document_setup_proposals;
BEGIN
 IF EXISTS(SELECT 1 FROM blocked_request_log WHERE attempt_key=p_batch AND user_id IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Invalid attempt retry'; END IF;
 BEGIN
 effective:=public.decide_document_setup(p_batch,p_ids,p_decision,p_reason,p_mode);
 EXCEPTION WHEN raise_exception THEN
 IF SQLERRM<>'We hold a valid copy. Doc07 s6: we use it again.' THEN RAISE; END IF;
 IF NOT public.has_role(auth.uid(),'senior_compliance_officer') THEN RAISE; END IF;
 FOR p IN SELECT * FROM document_setup_proposals WHERE id=ANY(p_ids) AND kind='extra' LOOP
 IF public.setup_held_valid(p.customer_id,p.document_code) THEN
 INSERT INTO blocked_request_log(attempt_key,customer_id,document_code,actor_role,stage,user_id) VALUES(p_batch,p.customer_id,p.document_code,'senior_compliance_officer','approval',auth.uid()) ON CONFLICT DO NOTHING;
 END IF;
 END LOOP;
 RETURN jsonb_build_object('blocked',true);
 END;
 RETURN jsonb_build_object('blocked',false,'effectiveAt',effective);
END $$;
REVOKE ALL ON FUNCTION public.propose_document_setup_logged(uuid,text,text,text,integer,jsonb,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.propose_document_setup_logged(uuid,text,text,text,integer,jsonb,text,text,text,text) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.decide_document_setup_logged(uuid,uuid[],text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.decide_document_setup_logged(uuid,uuid[],text,text,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.insights_check_group(reason text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
SELECT CASE WHEN reason IN ('right_type','type','wrong_document') THEN 'type'
 WHEN reason IN ('readable','pages','pages_missing','unreadable') THEN 'readable'
 WHEN reason IN ('expired','minimum_validity','issued_within','tenancy_ended','latest','amendments') THEN 'valid'
 WHEN reason IN ('matches_application','name_differs','owners','operators') THEN 'matches'
 WHEN reason IN ('language','translation') THEN 'language' ELSE 'other' END $$;

CREATE OR REPLACE FUNCTION public.get_staff_insights(p_from date,p_to date,p_document text DEFAULT '',p_type text DEFAULT '') RETURNS jsonb LANGUAGE sql STABLE SET search_path=public AS $$
WITH bounds AS (SELECT p_from::timestamp AT TIME ZONE 'Asia/Dubai' lo,(p_to+1)::timestamp AT TIME ZONE 'Asia/Dubai' hi),
-- Each event family uses its own event timestamp. Ticket filtering never leaks raw notes.
matching_tickets AS (SELECT t.* FROM tickets t WHERE (p_document='' OR t.document_code=p_document) AND (p_type='' OR t.ticket_type=p_type)),
t AS (SELECT t.* FROM matching_tickets t,bounds WHERE t.registered_at>=lo AND t.registered_at<hi),
h AS (SELECT h.ticket_id,h.action,h.to_status,h.created_at,h.actor_role,h.actor_id FROM ticket_history h JOIN matching_tickets t ON t.id=h.ticket_id,bounds WHERE h.created_at>=lo AND h.created_at<hi),
c AS (SELECT c.* FROM document_check_log c,bounds WHERE c.time>=lo AND c.time<hi AND (p_document='' OR c.document_code=p_document) AND (p_type='' OR EXISTS(SELECT 1 FROM matching_tickets t WHERE t.current_submission_key=c.submission_key OR t.source_event_key IN ('doc:'||c.submission_key::text,'handover:'||c.submission_key::text)))),
blocked AS (SELECT b.* FROM blocked_request_log b,bounds WHERE b.occurred_at>=lo AND b.occurred_at<hi AND (p_document='' OR b.document_code=p_document) AND (p_type='' OR p_type='document_check')),
customer_tickets AS (SELECT DISTINCT customer_id FROM t UNION SELECT DISTINCT t.customer_id FROM matching_tickets t JOIN h ON h.ticket_id=t.id),
asked AS (SELECT DISTINCT t.customer_id FROM matching_tickets t JOIN h ON h.ticket_id=t.id WHERE h.to_status='waiting_on_customer'),
passed_tickets AS (SELECT t.* FROM matching_tickets t WHERE EXISTS(SELECT 1 FROM document_check_log c WHERE c.outcome='passed' AND c.customer_id=t.customer_id AND c.document_code=t.document_code AND (c.submission_key=t.current_submission_key OR t.source_event_key='doc:'||c.submission_key::text))),
assessed AS (SELECT DISTINCT t.id FROM passed_tickets t JOIN h ON h.ticket_id=t.id WHERE h.action IN ('approve','accept_document','return','return_to_officer','ask_customer','ask_new_file')),
agreed AS (SELECT DISTINCT t.id FROM passed_tickets t JOIN h ON h.ticket_id=t.id WHERE h.action IN ('approve','accept_document') AND NOT EXISTS(SELECT 1 FROM ticket_history bad WHERE bad.ticket_id=t.id AND bad.action IN ('ask_customer','ask_new_file','return','return_to_officer'))),
second_decisions AS (SELECT h.* FROM h JOIN matching_tickets t ON t.id=h.ticket_id WHERE h.actor_role IN ('compliance_officer','senior_compliance_officer') AND h.actor_id IS DISTINCT FROM t.taken_by AND h.action IN ('approve','accept_document','return','return_to_officer','allow_exception','deny_exception')),
closures AS (SELECT t.id,t.registered_at,COALESCE(t.decided_at,(SELECT max(created_at) FROM ticket_history h WHERE h.ticket_id=t.id AND h.to_status='closed')) AS closed_at FROM matching_tickets t WHERE t.status='closed'),
durations AS (SELECT extract(epoch FROM(closed_at-registered_at))/86400.0 days FROM closures,bounds WHERE closed_at>=lo AND closed_at<hi AND closed_at>=registered_at),
open_t AS (SELECT *,greatest(0,(now() AT TIME ZONE 'Asia/Dubai')::date-(registered_at AT TIME ZONE 'Asia/Dubai')::date) AS age FROM t WHERE status<>'closed'),
pr AS (SELECT p.* FROM document_setup_proposals p WHERE (p_document='' OR p.document_code=p_document) AND (p_type='' OR p_type='document_check')),
sa AS (SELECT a.*,p.kind FROM document_setup_activity a JOIN pr p ON p.id=a.proposal_id LEFT JOIN document_setup_batches b ON b.id=a.batch_id,bounds WHERE a.created_at>=lo AND a.created_at<hi AND a.created_at<=now() AND (a.batch_id IS NULL OR (b.undone_at IS NULL AND b.effective_at<=now()))),
setup_counts AS (SELECT kind,action,count(*) n FROM sa WHERE action IN ('proposal','approved','returned') GROUP BY kind,action),
modes AS (SELECT a.mode,count(DISTINCT a.batch_id) n FROM sa a WHERE a.kind='rule' AND a.action IN ('approved','returned') GROUP BY a.mode),
u AS (SELECT * FROM document_uploads u,bounds WHERE u.uploaded_at>=lo AND u.uploaded_at<hi AND (p_document='' OR u.document_code=p_document) AND (p_type='' OR p_type='document_check')),
-- Only exact server-verified source links count. Legacy copies without provenance are not guessed.
shared_sources AS (SELECT DISTINCT source_upload_id FROM u WHERE source_upload_id IS NOT NULL),
baseline_requests AS (SELECT * FROM document_requests WHERE p_document='' OR document_code=p_document),
baseline_apps AS (SELECT application_id FROM applications WHERE application_status='Sent' AND (p_document='' OR EXISTS(SELECT 1 FROM document_register d WHERE d.application_id=applications.application_id AND d.document_code=p_document))),
statuses AS (SELECT status key,count(*) value FROM open_t GROUP BY status),
ages AS (SELECT CASE WHEN age<=1 THEN '0–1' WHEN age<=3 THEN '2–3' WHEN age<=7 THEN '4–7' ELSE '8+' END key,count(*) value FROM open_t GROUP BY 1),
reasons AS (SELECT public.insights_check_group(rule_failed) key,count(*) value FROM c WHERE outcome='fix' GROUP BY 1),
doc_requests AS (SELECT t.document_code key,count(*) value FROM h JOIN matching_tickets t ON t.id=h.ticket_id WHERE h.to_status='waiting_on_customer' AND t.document_code IS NOT NULL GROUP BY 1),
langs AS (SELECT response_language key,count(*) total,count(*) FILTER(WHERE outcome='fix') fix,count(*) FILTER(WHERE outcome='person') person FROM c WHERE response_language IN ('en','ar') GROUP BY 1)
SELECT jsonb_build_object(
'generatedAt',now(),
'baseline',jsonb_build_object('held',jsonb_build_object('n',(SELECT count(*) FROM periodic_review WHERE held_still_valid_and_current_at_review='Yes' AND on_ghaf_review_request_list='Yes' AND(p_document='' OR document_code=p_document)),'d',(SELECT count(*) FROM periodic_review WHERE p_document='' OR document_code=p_document)),'asked',jsonb_build_object('n',(SELECT count(DISTINCT r.application_id) FROM baseline_requests r JOIN baseline_apps a USING(application_id)),'d',(SELECT count(*) FROM baseline_apps)),'agreement',jsonb_build_object('n',(SELECT count(*) FROM document_register WHERE check_result='Accepted' AND(p_document='' OR document_code=p_document)),'d',(SELECT count(*) FROM document_register WHERE p_document='' OR document_code=p_document))),
'now',jsonb_build_object('blocked',(SELECT count(*) FROM blocked),'asked',jsonb_build_object('n',(SELECT count(*) FROM asked),'d',(SELECT count(*) FROM customer_tickets)),'agreement',jsonb_build_object('n',(SELECT count(*) FROM agreed),'d',(SELECT count(*) FROM assessed)),'returns',jsonb_build_object('n',(SELECT count(*) FROM second_decisions WHERE action IN ('return','return_to_officer')),'d',(SELECT count(*) FROM second_decisions))),
'statuses',COALESCE((SELECT jsonb_agg(s ORDER BY key) FROM statuses s),'[]'::jsonb),
'ages',COALESCE((SELECT jsonb_agg(s ORDER BY key) FROM ages s),'[]'::jsonb),
'oldest',(SELECT jsonb_build_object('code',ticket_code,'days',age) FROM open_t ORDER BY registered_at,ticket_code LIMIT 1),
'medianDays',(SELECT percentile_cont(0.5) WITHIN GROUP(ORDER BY days) FROM durations),
'reasons',COALESCE((SELECT jsonb_agg(s ORDER BY key) FROM reasons s),'[]'::jsonb),
'baselineReasons',COALESCE((SELECT jsonb_agg(s ORDER BY key) FROM(SELECT reason key,count(*) value FROM baseline_requests GROUP BY 1) s),'[]'::jsonb),
'documents',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',code,'value',coalesce(n.value,0),'baseline',coalesce(b.value,0)) ORDER BY code) FROM(SELECT document_code code FROM baseline_requests UNION SELECT key FROM doc_requests) codes LEFT JOIN doc_requests n ON n.key=code LEFT JOIN(SELECT document_code key,count(*) value FROM baseline_requests GROUP BY 1)b ON b.key=code),'[]'::jsonb),
'setup',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',kind||'_'||action,'value',n) ORDER BY kind,action) FROM setup_counts),'[]'::jsonb),
'modes',COALESCE((SELECT jsonb_agg(jsonb_build_object('key',mode,'value',n) ORDER BY mode) FROM modes),'[]'::jsonb),
'sharedUploads',(SELECT count(*) FROM shared_sources),'legacySharedUploads',(SELECT count(*) FROM u WHERE source_upload_id IS NULL AND file_path LIKE '%/'||submission_key::text||'-shared-%'),
'languages',COALESCE((SELECT jsonb_agg(s ORDER BY key) FROM langs s),'[]'::jsonb),
'documentCodes',(SELECT jsonb_agg(document_code ORDER BY document_code) FROM document_rules)
);
$$;
REVOKE ALL ON FUNCTION public.get_staff_insights(date,date,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_staff_insights(date,date,text,text) TO service_role;
CREATE INDEX IF NOT EXISTS insights_ticket_registered_idx ON public.tickets(registered_at,document_code,ticket_type);
CREATE INDEX IF NOT EXISTS insights_history_time_idx ON public.ticket_history(created_at,ticket_id);
CREATE INDEX IF NOT EXISTS insights_check_time_idx ON public.document_check_log(time,document_code);
CREATE INDEX IF NOT EXISTS insights_setup_time_idx ON public.document_setup_activity(created_at,proposal_id);
CREATE INDEX IF NOT EXISTS insights_upload_time_idx ON public.document_uploads(uploaded_at,document_code);
