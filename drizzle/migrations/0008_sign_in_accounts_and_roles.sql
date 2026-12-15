CREATE TYPE public.app_role AS ENUM ('customer', 'service_officer', 'compliance_officer', 'senior_compliance_officer');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.account_links (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id text NOT NULL UNIQUE CHECK (account_id ~ '^(CU-[0-9]{5}|SO-[0-9]{2}|CO-[0-9]{2}|SCO-[0-9]{2})$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.account_links TO authenticated;
GRANT ALL ON public.account_links TO service_role;
ALTER TABLE public.account_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own account link" ON public.account_links FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE SEQUENCE public.customer_id_seq START WITH 9002 MINVALUE 9002;
CREATE OR REPLACE FUNCTION public.next_customer_id()
RETURNS text LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'CU-' || lpad(nextval('public.customer_id_seq')::text, 5, '0')
$$;
REVOKE EXECUTE ON FUNCTION public.next_customer_id() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_customer_id() TO service_role;
REVOKE ALL ON SEQUENCE public.customer_id_seq FROM public, anon, authenticated;

ALTER TABLE public.handover_log DROP CONSTRAINT handover_log_customer_id_check, ADD CONSTRAINT handover_log_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.tickets DROP CONSTRAINT tickets_customer_id_check, ADD CONSTRAINT tickets_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.customer_reviews DROP CONSTRAINT customer_reviews_customer_id_check, ADD CONSTRAINT customer_reviews_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.reminder_log DROP CONSTRAINT reminder_log_customer_id_check, ADD CONSTRAINT reminder_log_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.reminder_preferences DROP CONSTRAINT reminder_preferences_customer_id_check, ADD CONSTRAINT reminder_preferences_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.vault_access_log DROP CONSTRAINT vault_access_log_customer_id_check, ADD CONSTRAINT vault_access_log_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.vault_otp_codes DROP CONSTRAINT vault_otp_codes_customer_id_check, ADD CONSTRAINT vault_otp_codes_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');
ALTER TABLE public.chat_feedback_log DROP CONSTRAINT chat_feedback_log_customer_id_check, ADD CONSTRAINT chat_feedback_log_customer_id_check CHECK (customer_id ~ '^CU-[0-9]{5}$');