CREATE TABLE public.document_setup_batches (id uuid PRIMARY KEY, actor_id text NOT NULL, decision text NOT NULL CHECK(decision IN ('approved','returned')), reason text NOT NULL, proposal_ids uuid[] NOT NULL, mode text NOT NULL CHECK(mode IN ('single','bulk')), effective_at timestamptz NOT NULL DEFAULT now()+interval '10 seconds', undone_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.document_setup_proposals (id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('rule','extra')), document_code text NOT NULL REFERENCES public.document_rules(document_code), customer_id text, proposed_by text NOT NULL, proposed_role text NOT NULL, base_version integer NOT NULL DEFAULT 0, changes jsonb NOT NULL DEFAULT '{}', reason text NOT NULL, reason_en text NOT NULL, reason_ar text NOT NULL, source text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','returned')), batch_id uuid REFERENCES public.document_setup_batches(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.document_rule_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), proposal_id uuid NOT NULL UNIQUE REFERENCES public.document_setup_proposals(id), document_code text NOT NULL REFERENCES public.document_rules(document_code), version integer NOT NULL, changes jsonb NOT NULL, batch_id uuid NOT NULL REFERENCES public.document_setup_batches(id), UNIQUE(document_code,version));
CREATE TABLE public.customer_document_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), proposal_id uuid NOT NULL UNIQUE REFERENCES public.document_setup_proposals(id), customer_id text NOT NULL, document_code text NOT NULL REFERENCES public.document_rules(document_code), reason_en text NOT NULL, reason_ar text NOT NULL, batch_id uuid NOT NULL REFERENCES public.document_setup_batches(id), opened_at timestamptz, sent_at timestamptz);
CREATE TABLE public.document_setup_activity (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), proposal_id uuid NOT NULL REFERENCES public.document_setup_proposals(id), batch_id uuid REFERENCES public.document_setup_batches(id), actor_id text NOT NULL, actor_role text NOT NULL, action text NOT NULL, reason text NOT NULL, changes jsonb NOT NULL DEFAULT '{}', mode text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX document_setup_proposals_status_time_idx ON public.document_setup_proposals(status,created_at);
CREATE INDEX document_setup_proposals_document_idx ON public.document_setup_proposals(document_code);
CREATE INDEX document_setup_proposals_author_idx ON public.document_setup_proposals(proposed_by,created_at);
CREATE INDEX document_setup_proposals_batch_idx ON public.document_setup_proposals(batch_id);
CREATE INDEX document_rule_versions_live_idx ON public.document_rule_versions(document_code,version DESC);
CREATE INDEX document_rule_versions_batch_idx ON public.document_rule_versions(batch_id);
CREATE INDEX customer_document_requests_customer_idx ON public.customer_document_requests(customer_id,document_code);
CREATE INDEX customer_document_requests_batch_idx ON public.customer_document_requests(batch_id);
CREATE INDEX document_setup_activity_proposal_time_idx ON public.document_setup_activity(proposal_id,created_at);
CREATE INDEX document_setup_activity_batch_idx ON public.document_setup_activity(batch_id);
GRANT ALL ON public.document_setup_batches,public.document_setup_proposals,public.document_rule_versions,public.customer_document_requests,public.document_setup_activity TO service_role;
REVOKE ALL ON public.document_setup_batches,public.document_setup_proposals,public.document_rule_versions,public.customer_document_requests,public.document_setup_activity FROM anon,authenticated;
ALTER TABLE public.document_setup_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_setup_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_rule_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_document_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_setup_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_check_log ADD COLUMN rule_snapshot jsonb;
CREATE FUNCTION public.setup_rule_supported(c jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT c->>'valid_rule' IN ('Not expired','Not expired, with 30 days or more before it expires','A tenancy contract must be in force','Approved by the firm''s board','All pages of each month','Issued by the company register','Signed by the auditor','The latest version','The latest version with all amendments','Signed, and names each person who may operate the account','Shows every owner of 25% or more','Signed by an owner or director') AND c->>'issued_within' IN ('No limit','1 months','2 months','3 months','6 months','12 months','18 months','24 months','3 months for a utility bill') AND length(trim(c->>'rule_en'))>0 AND length(trim(c->>'rule_ar'))>0 $$;
CREATE FUNCTION public.setup_live_version(p_code text) RETURNS integer LANGUAGE sql STABLE SET search_path=public AS $$ SELECT coalesce(max(v.version),0) FROM public.document_rule_versions v JOIN public.document_setup_batches b ON b.id=v.batch_id WHERE v.document_code=p_code AND b.undone_at IS NULL AND b.effective_at<=now() $$;
CREATE FUNCTION public.setup_held_valid(p_customer text,p_code text) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.periodic_review WHERE customer_id=p_customer AND document_code=p_code AND ghaf_holds_document='Yes' AND held_still_valid_and_current_at_review='Yes') $$;
CREATE FUNCTION public.propose_document_setup(p_id uuid,p_kind text,p_code text,p_customer text,p_base integer,p_changes jsonb,p_reason text,p_en text,p_ar text,p_source text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor text; actor_role text; existing public.document_setup_proposals;
BEGIN
actor:=public.my_account_id(); SELECT role::text INTO actor_role FROM public.user_roles WHERE user_id=auth.uid() AND role IN ('compliance_officer','senior_compliance_officer') LIMIT 1;
IF actor IS NULL OR actor_role IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
PERFORM pg_advisory_xact_lock(714091);
SELECT * INTO existing FROM public.document_setup_proposals WHERE id=p_id;
IF FOUND THEN IF existing.proposed_by=actor AND existing.kind=p_kind AND existing.document_code=p_code AND existing.customer_id IS NOT DISTINCT FROM p_customer AND existing.changes=p_changes AND existing.reason=p_reason AND existing.reason_en=p_en AND existing.reason_ar=p_ar AND existing.source=p_source AND existing.base_version=p_base THEN RETURN p_id; ELSE RAISE EXCEPTION 'A retry cannot change the proposal'; END IF; END IF;
IF p_kind NOT IN ('rule','extra') OR coalesce(length(trim(p_reason)),0)=0 OR coalesce(length(trim(p_en)),0)=0 OR coalesce(length(trim(p_ar)),0)=0 OR p_source !~ '^Doc07 s[0-9]' THEN RAISE EXCEPTION 'Complete both languages, reason and source'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.document_rules WHERE document_code=p_code) THEN RAISE EXCEPTION 'Unknown document'; END IF;
IF p_kind='rule' THEN
IF p_customer IS NOT NULL OR NOT coalesce(public.setup_rule_supported(p_changes),false) THEN RAISE EXCEPTION 'Choose supported rules and both languages'; END IF;
IF p_base<>public.setup_live_version(p_code) THEN RAISE EXCEPTION 'Rule changed. Refresh and try again'; END IF;
ELSE
IF p_customer IS NULL OR NOT EXISTS(SELECT 1 FROM public.account_links WHERE account_id=p_customer) THEN RAISE EXCEPTION 'Unknown customer'; END IF;
IF public.setup_held_valid(p_customer,p_code) THEN RAISE EXCEPTION 'We hold a valid copy. Doc07 s6: we use it again.'; END IF;
IF EXISTS(SELECT 1 FROM public.document_setup_proposals p LEFT JOIN public.document_setup_batches b ON b.id=p.batch_id WHERE p.kind='extra' AND p.customer_id=p_customer AND p.document_code=p_code AND (p.status='pending' OR (p.status='approved' AND b.undone_at IS NULL))) THEN RAISE EXCEPTION 'This document is already requested'; END IF;
END IF;
INSERT INTO public.document_setup_proposals(id,kind,document_code,customer_id,proposed_by,proposed_role,base_version,changes,reason,reason_en,reason_ar,source) VALUES(p_id,p_kind,p_code,p_customer,actor,actor_role,p_base,p_changes,p_reason,p_en,p_ar,p_source);
INSERT INTO public.document_setup_activity(proposal_id,actor_id,actor_role,action,reason,changes,mode) VALUES(p_id,actor,actor_role,'proposal',p_reason,p_changes,'single'); RETURN p_id;
END $$;
CREATE FUNCTION public.decide_document_setup(p_batch uuid,p_ids uuid[],p_decision text,p_reason text,p_mode text) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor text; p public.document_setup_proposals; effective timestamptz; existing public.document_setup_batches; next_version integer;
BEGIN
actor:=public.my_account_id(); IF actor IS NULL OR NOT public.has_role(auth.uid(),'senior_compliance_officer') THEN RAISE EXCEPTION 'Unauthorized'; END IF;
PERFORM pg_advisory_xact_lock(714091);
SELECT * INTO existing FROM public.document_setup_batches WHERE id=p_batch;
IF FOUND THEN IF existing.actor_id=actor AND existing.proposal_ids=p_ids AND existing.decision=p_decision AND existing.reason=p_reason AND existing.mode=p_mode THEN RETURN existing.effective_at; ELSE RAISE EXCEPTION 'A retry cannot change the decision'; END IF; END IF;
IF cardinality(p_ids)<1 OR cardinality(p_ids)>100 OR cardinality(p_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) OR p_decision NOT IN ('approved','returned') OR p_mode NOT IN ('single','bulk') OR (p_mode='single' AND cardinality(p_ids)<>1) OR coalesce(length(trim(p_reason)),0)=0 THEN RAISE EXCEPTION 'Choose items and give a reason'; END IF;
IF (SELECT count(*) FROM public.document_setup_proposals WHERE id=ANY(p_ids))<>cardinality(p_ids) THEN RAISE EXCEPTION 'Unknown proposal'; END IF;
FOR p IN SELECT * FROM public.document_setup_proposals WHERE id=ANY(p_ids) ORDER BY created_at FOR UPDATE LOOP
IF p.status<>'pending' THEN RAISE EXCEPTION 'Item changed. Refresh and try again'; END IF;
IF p.proposed_by=actor THEN RAISE EXCEPTION 'You proposed this'; END IF;
IF p_decision='approved' AND p.kind='extra' AND public.setup_held_valid(p.customer_id,p.document_code) THEN RAISE EXCEPTION 'We hold a valid copy. Doc07 s6: we use it again.'; END IF;
IF p_decision='approved' AND p.kind='rule' THEN
IF p.base_version<>public.setup_live_version(p.document_code) OR EXISTS(SELECT 1 FROM public.document_rule_versions v JOIN public.document_setup_batches b ON b.id=v.batch_id WHERE v.document_code=p.document_code AND b.undone_at IS NULL AND b.effective_at>now()) OR (SELECT count(*) FROM public.document_setup_proposals WHERE id=ANY(p_ids) AND kind='rule' AND document_code=p.document_code)>1 THEN RAISE EXCEPTION 'Rule changed or has a pending activation'; END IF;
END IF;
END LOOP;
effective:=clock_timestamp()+interval '10 seconds';
INSERT INTO public.document_setup_batches(id,actor_id,decision,reason,proposal_ids,mode,effective_at) VALUES(p_batch,actor,p_decision,p_reason,p_ids,p_mode,effective);
FOR p IN SELECT * FROM public.document_setup_proposals WHERE id=ANY(p_ids) LOOP
UPDATE public.document_setup_proposals SET status=p_decision,batch_id=p_batch WHERE id=p.id;
INSERT INTO public.document_setup_activity(proposal_id,batch_id,actor_id,actor_role,action,reason,changes,mode) VALUES(p.id,p_batch,actor,'senior_compliance_officer',p_decision,p_reason,p.changes,p_mode);
IF p_decision='approved' THEN
IF p.kind='rule' THEN
SELECT coalesce(max(version),0)+1 INTO next_version FROM public.document_rule_versions WHERE document_code=p.document_code;
INSERT INTO public.document_rule_versions(proposal_id,document_code,version,changes,batch_id) VALUES(p.id,p.document_code,next_version,p.changes,p_batch) ON CONFLICT(proposal_id) DO UPDATE SET version=excluded.version,changes=excluded.changes,batch_id=excluded.batch_id;
ELSE
INSERT INTO public.customer_document_requests(proposal_id,customer_id,document_code,reason_en,reason_ar,batch_id) VALUES(p.id,p.customer_id,p.document_code,p.reason_en,p.reason_ar,p_batch) ON CONFLICT(proposal_id) DO UPDATE SET batch_id=excluded.batch_id,opened_at=NULL,sent_at=NULL;
END IF;
INSERT INTO public.document_setup_activity(proposal_id,batch_id,actor_id,actor_role,action,reason,changes,mode,created_at) VALUES(p.id,p_batch,actor,'senior_compliance_officer',CASE WHEN p.kind='extra' THEN 'extra_request' ELSE 'activation' END,p_reason,p.changes,p_mode,effective);
END IF;
END LOOP; RETURN effective;
END $$;
CREATE FUNCTION public.undo_document_setup(p_batch uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor text; b public.document_setup_batches; p public.document_setup_proposals;
BEGIN actor:=public.my_account_id(); IF actor IS NULL OR NOT public.has_role(auth.uid(),'senior_compliance_officer') THEN RAISE EXCEPTION 'Unauthorized'; END IF;
PERFORM pg_advisory_xact_lock(714091); SELECT * INTO b FROM public.document_setup_batches WHERE id=p_batch FOR UPDATE;
IF NOT FOUND OR b.actor_id<>actor THEN RAISE EXCEPTION 'Unauthorized'; END IF;
IF b.undone_at IS NOT NULL THEN RETURN; END IF;
IF clock_timestamp()>=b.effective_at THEN RAISE EXCEPTION 'Undo has expired'; END IF;
UPDATE public.document_setup_batches SET undone_at=clock_timestamp() WHERE id=p_batch;
FOR p IN SELECT * FROM public.document_setup_proposals WHERE batch_id=p_batch LOOP
UPDATE public.document_setup_proposals SET status='pending',batch_id=NULL WHERE id=p.id;
INSERT INTO public.document_setup_activity(proposal_id,batch_id,actor_id,actor_role,action,reason,changes,mode) VALUES(p.id,p_batch,actor,'senior_compliance_officer','undo',b.reason,p.changes,b.mode);
END LOOP; END $$;
CREATE FUNCTION public.open_customer_document_request(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
UPDATE public.customer_document_requests r SET opened_at=coalesce(opened_at,now()) FROM public.document_setup_batches b WHERE r.id=p_id AND r.customer_id=public.my_account_id() AND public.has_role(auth.uid(),'customer') AND b.id=r.batch_id AND b.undone_at IS NULL AND b.effective_at<=now() AND r.sent_at IS NULL AND NOT public.setup_held_valid(r.customer_id,r.document_code);
END $$;
CREATE FUNCTION public.complete_customer_document_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
UPDATE public.customer_document_requests r SET sent_at=NEW.uploaded_at FROM public.document_setup_batches b WHERE r.customer_id=NEW.customer_id AND r.document_code=NEW.document_code AND r.batch_id=b.id AND b.undone_at IS NULL AND b.effective_at<=NEW.uploaded_at AND r.sent_at IS NULL; RETURN NEW; END $$;
CREATE TRIGGER complete_customer_document_request AFTER INSERT ON public.document_uploads FOR EACH ROW EXECUTE FUNCTION public.complete_customer_document_request();
REVOKE EXECUTE ON FUNCTION public.setup_rule_supported(jsonb),public.setup_live_version(text),public.setup_held_valid(text,text),public.complete_customer_document_request() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.setup_rule_supported(jsonb),public.setup_live_version(text),public.setup_held_valid(text,text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.propose_document_setup(uuid,text,text,text,integer,jsonb,text,text,text,text),public.decide_document_setup(uuid,uuid[],text,text,text),public.undo_document_setup(uuid),public.open_customer_document_request(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.propose_document_setup(uuid,text,text,text,integer,jsonb,text,text,text,text),public.decide_document_setup(uuid,uuid[],text,text,text),public.undo_document_setup(uuid),public.open_customer_document_request(uuid) TO authenticated,service_role;