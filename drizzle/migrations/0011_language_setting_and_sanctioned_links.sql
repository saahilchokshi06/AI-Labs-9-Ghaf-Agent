ALTER TABLE public.account_links ADD COLUMN ui_language text CHECK (ui_language IN ('en','ar'));
ALTER TABLE public.customer_profiles ADD COLUMN sanctioned_links text[] NOT NULL DEFAULT '{}';
UPDATE public.customer_profiles SET sanctioned_links = ARRAY['none'] WHERE customer_id IN ('CU-00442','CU-00435','CU-01441','CU-00436');