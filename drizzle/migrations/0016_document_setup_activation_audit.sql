ALTER TABLE public.document_setup_batches ADD COLUMN activated_at timestamptz;
CREATE FUNCTION public.record_live_document_setup() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.document_setup_batches; p public.document_setup_proposals;
BEGIN
FOR b IN SELECT * FROM public.document_setup_batches WHERE decision='approved' AND undone_at IS NULL AND effective_at<=now() AND activated_at IS NULL ORDER BY effective_at FOR UPDATE SKIP LOCKED LOOP
FOR p IN SELECT * FROM public.document_setup_proposals WHERE batch_id=b.id AND status='approved' LOOP
INSERT INTO public.document_setup_activity(proposal_id,batch_id,actor_id,actor_role,action,reason,changes,mode) VALUES(p.id,b.id,b.actor_id,'senior_compliance_officer','live',b.reason,p.changes,b.mode);
END LOOP;
UPDATE public.document_setup_batches SET activated_at=now() WHERE id=b.id;
END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_live_document_setup() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_live_document_setup() TO service_role;