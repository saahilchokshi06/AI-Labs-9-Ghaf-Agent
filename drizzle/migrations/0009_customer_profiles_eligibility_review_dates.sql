CREATE TABLE public.eligibility_countries (
  code text PRIMARY KEY,
  country text NOT NULL,
  "group" text NOT NULL CHECK ("group" IN ('A','B','C','D')),
  open_account text NOT NULL,
  receive_payments_from text NOT NULL,
  send_payments_to text NOT NULL,
  basis text,
  source_file text NOT NULL DEFAULT 'eligibility_countries.csv',
  imported_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.eligibility_countries IS 'Imported read-only copy of eligibility_countries.csv (Doc07 s2.2, Appendix A).';
ALTER TABLE public.eligibility_countries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.eligibility_countries FROM public, anon, authenticated;
GRANT ALL ON public.eligibility_countries TO service_role;

CREATE TABLE public.eligibility_industries (
  industry text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('Refused','Higher risk')),
  source_file text NOT NULL DEFAULT 'eligibility_industries.csv',
  imported_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.eligibility_industries IS 'Imported read-only copy of eligibility_industries.csv (Doc07 s2.3, Appendix B).';
ALTER TABLE public.eligibility_industries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.eligibility_industries FROM public, anon, authenticated;
GRANT ALL ON public.eligibility_industries TO service_role;

CREATE OR REPLACE FUNCTION public.my_account_id()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT account_id FROM public.account_links WHERE user_id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.my_account_id() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_account_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
    AND role IN ('service_officer','compliance_officer','senior_compliance_officer'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;

CREATE TABLE public.customer_profiles (
  customer_id text PRIMARY KEY CHECK (customer_id ~ '^CU-[0-9]{5}$'),
  full_name text,
  position text,
  work_email text,
  preferred_language text CHECK (preferred_language IN ('en','ar')),
  mobile text,
  legal_name text,
  trading_name text,
  trade_licence_number text,
  country_incorporated text,
  business_type text CHECK (business_type IN ('Trading or services company','Technology or online commerce company','Licensed payment or financial firm','Investment fund or asset manager','Other')),
  year_established integer CHECK (year_established BETWEEN 1900 AND 2100),
  employees_band text CHECK (employees_band IN ('1-9','10-49','50-249','250+')),
  owned_outside_uae boolean,
  owner_countries text[] NOT NULL DEFAULT '{}',
  holds_financial_licence boolean,
  regulator text,
  licence_types text[] NOT NULL DEFAULT '{}',
  licence_number text,
  sectors text[] NOT NULL DEFAULT '{}',
  holds_bank_account boolean,
  owners_25pct integer CHECK (owners_25pct BETWEEN 0 AND 20),
  account_operators integer CHECK (account_operators BETWEEN 0 AND 20),
  sections_saved text[] NOT NULL DEFAULT '{}',
  checklist_snapshot text,
  completed_at timestamptz,
  confirmed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.customer_profiles IS 'App-owned customer profile (Doc08 pre-application form v4 numbering). Holds the customer''s own name, work email and mobile by owner decision; never copy them into logs or tickets.';
GRANT SELECT, INSERT, UPDATE ON public.customer_profiles TO authenticated;
GRANT ALL ON public.customer_profiles TO service_role;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers read own profile, staff read all" ON public.customer_profiles FOR SELECT TO authenticated
  USING (customer_id = (select public.my_account_id()) OR (select public.is_staff((select auth.uid()))));
CREATE POLICY "Customers create own profile" ON public.customer_profiles FOR INSERT TO authenticated
  WITH CHECK (customer_id = (select public.my_account_id()));
CREATE POLICY "Customers update own profile" ON public.customer_profiles FOR UPDATE TO authenticated
  USING (customer_id = (select public.my_account_id())) WITH CHECK (customer_id = (select public.my_account_id()));

INSERT INTO public.customer_profiles (customer_id, full_name, position, work_email, preferred_language, legal_name, trade_licence_number,
  country_incorporated, business_type, year_established, employees_band, owned_outside_uae, holds_financial_licence, sectors,
  holds_bank_account, owners_25pct, account_operators, sections_saved, completed_at)
VALUES
  ('CU-00442','Fatima Al Mansoori','Managing director','fatima@alnoor-trading.example','en','Al Noor Trading LLC','DED-784512','AE','Other',2014,'10-49',false,false,ARRAY['none'],false,1,1,ARRAY['A','B','C','D','E'],now()),
  ('CU-00435','Omar Al Suwaidi','Managing director','omar@desertcedar.example','en','Desert Cedar Logistics LLC','DED-639271','AE','Trading or services company',2016,'10-49',false,false,ARRAY['none'],false,1,1,ARRAY['A','B','C','D','E'],now()),
  ('CU-01441','Layla Al Hashemi','Chief executive','layla@gulfhorizon.example','en','Gulf Horizon Engineering LLC','ADGM-552908','AE','Investment fund or asset manager',2012,'50-249',false,false,ARRAY['none'],false,1,1,ARRAY['A','B','C','D','E'],now()),
  ('CU-00436','Tariq Al Nuaimi','Owner','tariq@oasispalm.example','en','Oasis Palm Foods LLC','DED-410367','AE','Technology or online commerce company',2019,'1-9',false,false,ARRAY['none'],false,1,1,ARRAY['A','B','C','D','E'],now())
ON CONFLICT (customer_id) DO NOTHING;

CREATE TABLE public.demo_review_dates (
  customer_id text PRIMARY KEY CHECK (customer_id ~ '^CU-[0-9]{5}$'),
  opened_offset_days integer NOT NULL DEFAULT -5,
  due_offset_days integer NOT NULL DEFAULT 30 CHECK (due_offset_days >= 0)
);
COMMENT ON TABLE public.demo_review_dates IS 'App-owned demo review dates, relative to today (Asia/Dubai). periodic_review.review_due_date stays as imported.';
ALTER TABLE public.demo_review_dates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_review_dates FROM public, anon, authenticated;
GRANT ALL ON public.demo_review_dates TO service_role;
INSERT INTO public.demo_review_dates (customer_id) VALUES ('CU-00442'),('CU-00435'),('CU-01441'),('CU-00436'),('CU-09001') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.open_eligibility_ticket(p_customer text, p_status text, p_detail text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_code text; v_id uuid;
BEGIN
  IF p_status NOT IN ('awaiting_compliance','awaiting_senior') THEN RAISE EXCEPTION 'invalid status'; END IF;
  v_code := 'TK-' || nextval('public.ticket_code_seq')::text;
  INSERT INTO public.tickets (ticket_code, customer_id, document_code, ticket_type, status, origin, source_event_key)
  VALUES (v_code, p_customer, NULL, 'exception', p_status, 'event', 'eligibility:' || p_customer || ':' || p_status)
  ON CONFLICT (source_event_key) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NOT NULL THEN
    INSERT INTO public.ticket_history (ticket_id, ticket_code, actor_id, actor_role, action, from_status, to_status, detail)
    VALUES (v_id, v_code, 'SYSTEM', 'system', 'created', NULL, p_status, p_detail);
    RETURN v_code;
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.open_eligibility_ticket(text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_eligibility_ticket(text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.record_checklist_change(p_customer text, p_detail text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_t record;
BEGIN
  SELECT id, ticket_code, status INTO v_t FROM public.tickets
  WHERE customer_id = p_customer AND status <> 'closed'
  ORDER BY (source_event_key LIKE 'eligibility:%') DESC, registered_at DESC LIMIT 1;
  IF v_t.id IS NOT NULL THEN
    INSERT INTO public.ticket_history (ticket_id, ticket_code, actor_id, actor_role, action, from_status, to_status, detail)
    VALUES (v_t.id, v_t.ticket_code, 'SYSTEM', 'system', 'checklist_changed', v_t.status, v_t.status, p_detail);
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_checklist_change(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_checklist_change(text, text) TO service_role;