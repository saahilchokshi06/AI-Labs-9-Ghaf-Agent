-- Attempt keys must keep exactly the same payload across retries, without saving the text itself.
ALTER TABLE public.blocked_request_log ADD COLUMN fingerprint text;
CREATE OR REPLACE FUNCTION public.propose_document_setup_logged(p_id uuid,p_kind text,p_code text,p_customer text,p_base integer,p_changes jsonb,p_reason text,p_en text,p_ar text,p_source text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid; v_role text; fp text; prior public.blocked_request_log;
BEGIN
 fp:=md5(jsonb_build_array(p_kind,p_code,p_customer,p_base,p_changes,p_reason,p_en,p_ar,p_source)::text);
 SELECT * INTO prior FROM blocked_request_log WHERE attempt_key=p_id LIMIT 1;
 IF FOUND THEN
 IF prior.user_id IS DISTINCT FROM auth.uid() OR prior.customer_id IS DISTINCT FROM p_customer OR prior.document_code<>p_code OR prior.stage<>'proposal' OR (prior.fingerprint IS NOT NULL AND prior.fingerprint<>fp) THEN RAISE EXCEPTION 'Invalid attempt retry'; END IF;
 IF public.my_account_id() IS NULL OR NOT (public.has_role(auth.uid(),'compliance_officer') OR public.has_role(auth.uid(),'senior_compliance_officer')) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 RETURN jsonb_build_object('blocked',true);
 END IF;
 BEGIN
 v_id:=public.propose_document_setup(p_id,p_kind,p_code,p_customer,p_base,p_changes,p_reason,p_en,p_ar,p_source);
 EXCEPTION WHEN raise_exception THEN
 IF SQLERRM<>'We hold a valid copy. Doc07 s6: we use it again.' THEN RAISE; END IF;
 SELECT role::text INTO v_role FROM user_roles WHERE user_id=auth.uid() AND role IN ('compliance_officer','senior_compliance_officer') LIMIT 1;
 IF v_role IS NULL OR p_kind<>'extra' OR NOT public.setup_held_valid(p_customer,p_code) THEN RAISE; END IF;
 INSERT INTO blocked_request_log(attempt_key,customer_id,document_code,actor_role,stage,user_id,fingerprint) VALUES(p_id,p_customer,p_code,v_role,'proposal',auth.uid(),fp) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('blocked',true);
 END;
 RETURN jsonb_build_object('blocked',false,'id',v_id);
END $$;
CREATE OR REPLACE FUNCTION public.decide_document_setup_logged(p_batch uuid,p_ids uuid[],p_decision text,p_reason text,p_mode text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE effective timestamptz; p public.document_setup_proposals; fp text;
BEGIN
 fp:=md5(jsonb_build_array(p_ids,p_decision,p_reason,p_mode)::text);
 IF EXISTS(SELECT 1 FROM blocked_request_log WHERE attempt_key=p_batch AND (user_id IS DISTINCT FROM auth.uid() OR stage<>'approval' OR (fingerprint IS NOT NULL AND fingerprint<>fp))) THEN RAISE EXCEPTION 'Invalid attempt retry'; END IF;
 IF EXISTS(SELECT 1 FROM blocked_request_log WHERE attempt_key=p_batch) THEN
 IF public.my_account_id() IS NULL OR NOT public.has_role(auth.uid(),'senior_compliance_officer') THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 RETURN jsonb_build_object('blocked',true);
 END IF;
 BEGIN
 effective:=public.decide_document_setup(p_batch,p_ids,p_decision,p_reason,p_mode);
 EXCEPTION WHEN raise_exception THEN
 IF SQLERRM<>'We hold a valid copy. Doc07 s6: we use it again.' THEN RAISE; END IF;
 IF NOT public.has_role(auth.uid(),'senior_compliance_officer') OR public.my_account_id() IS NULL THEN RAISE; END IF;
 -- The underlying decision validates in order; validate the entire batch before recording any blocked attempt.
 IF EXISTS(SELECT 1 FROM document_setup_proposals WHERE id=ANY(p_ids) AND (status<>'pending' OR proposed_by=public.my_account_id())) THEN RAISE EXCEPTION 'Item changed or you proposed this'; END IF;
 FOR p IN SELECT * FROM document_setup_proposals WHERE id=ANY(p_ids) AND kind='extra' LOOP
 IF public.setup_held_valid(p.customer_id,p.document_code) THEN
 INSERT INTO blocked_request_log(attempt_key,customer_id,document_code,actor_role,stage,user_id,fingerprint) VALUES(p_batch,p.customer_id,p.document_code,'senior_compliance_officer','approval',auth.uid(),fp) ON CONFLICT DO NOTHING;
 END IF;
 END LOOP;
 RETURN jsonb_build_object('blocked',true);
 END;
 RETURN jsonb_build_object('blocked',false,'effectiveAt',effective);
END $$;
