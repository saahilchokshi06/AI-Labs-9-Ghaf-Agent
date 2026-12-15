-- 1. Demo customers (fictional sample names only)
CREATE TABLE public.demo_customers (
  customer_id text PRIMARY KEY CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  business_name text NOT NULL,
  contact_name text NOT NULL,
  is_sample boolean NOT NULL DEFAULT true
);
GRANT ALL ON public.demo_customers TO service_role;
REVOKE ALL ON public.demo_customers FROM PUBLIC, anon, authenticated;
ALTER TABLE public.demo_customers ENABLE ROW LEVEL SECURITY;

INSERT INTO public.demo_customers (customer_id, business_name, contact_name, is_sample) VALUES
  ('CU-00442', 'Al Noor Trading LLC', 'Fatima Al Mansoori', true),
  ('CU-00435', 'Desert Cedar Logistics LLC', 'Omar Al Suwaidi', true),
  ('CU-01441', 'Gulf Horizon Engineering LLC', 'Layla Al Hashemi', true),
  ('CU-00436', 'Oasis Palm Foods LLC', 'Tariq Al Nuaimi', true)
ON CONFLICT (customer_id) DO NOTHING;

-- 2. Fix guides (Doc07 s3)
CREATE TABLE public.fix_guides (
  reason_key text PRIMARY KEY,
  title_en text NOT NULL,
  title_ar text NOT NULL,
  body_en text NOT NULL,
  body_ar text NOT NULL,
  source text NOT NULL DEFAULT 'Doc07 s3'
);
GRANT ALL ON public.fix_guides TO service_role;
REVOKE ALL ON public.fix_guides FROM PUBLIC, anon, authenticated;
ALTER TABLE public.fix_guides ENABLE ROW LEVEL SECURITY;

INSERT INTO public.fix_guides (reason_key, title_en, title_ar, body_en, body_ar, source) VALUES
  (
    'unreadable',
    'Unreadable',
    'غير واضح للقراءة',
    'Scan in good light, flat, with every edge of every page in the frame and all words and numbers clear. Still stuck? Talk to a person.',
    'امسح المستند في إضاءة جيدة وبشكل مسطح، مع ظهور جميع حواف كل صفحة ووضوح جميع الكلمات والأرقام. ما زلت بحاجة إلى مساعدة؟ تحدث إلى شخص.',
    'Doc07 s3'
  ),
  (
    'issued_too_long_ago',
    'Issued too long ago',
    'صدر منذ مدة طويلة',
    'Check the issue limit for this document type and the oldest issue date we can use, then ask the issuer for a newer copy. Still stuck? Talk to a person.',
    'تحقق من الحد الزمني لإصدار هذا النوع من المستندات وأقدم تاريخ إصدار مقبول، ثم اطلب نسخة أحدث من الجهة المصدرة. ما زلت بحاجة إلى مساعدة؟ تحدث إلى شخص.',
    'Doc07 s3'
  ),
  (
    'wrong_document',
    'Wrong document',
    'مستند غير مطابق',
    'Check what the right document is called and what it usually shows, then send that document instead. Still stuck? Talk to a person.',
    'تحقق من اسم المستند المطلوب وما يظهر فيه عادةً، ثم أرسل ذلك المستند بدلاً منه. ما زلت بحاجة إلى مساعدة؟ تحدث إلى شخص.',
    'Doc07 s3'
  ),
  (
    'expired',
    'Expired',
    'منتهي الصلاحية',
    'Renew it with the authority that issued it. A trade licence needs 30 days or more left before it expires. Still stuck? Talk to a person.',
    'جدّد المستند لدى الجهة التي أصدرته. تحتاج الرخصة التجارية إلى بقاء 30 يوماً أو أكثر قبل انتهائها. ما زلت بحاجة إلى مساعدة؟ تحدث إلى شخص.',
    'Doc07 s3'
  ),
  (
    'pages_missing',
    'Pages missing',
    'صفحات ناقصة',
    'Send every page of the document, including back pages and any attached pages. Still stuck? Talk to a person.',
    'أرسل جميع صفحات المستند، بما في ذلك الصفحات الخلفية وأي مرفقات. ما زلت بحاجة إلى مساعدة؟ تحدث إلى شخص.',
    'Doc07 s3'
  ),
  (
    'name_differs',
    'Name differs from the form',
    'الاسم يختلف عن النموذج',
    'Send it in the legal name on your form. If it is a trading name, tell us and a service officer will check. Still stuck? Talk to a person.',
    'أرسل المستند بالاسم القانوني الوارد في النموذج. إذا كان اسماً تجارياً، فأخبرنا وسيتحقق موظف الخدمة. ما زلت بحاجة إلى مساعدة؟ تحدث إلى شخص.',
    'Doc07 s3'
  )
ON CONFLICT (reason_key) DO NOTHING;

-- 3. Reminder log and preferences (Doc06 contact rules)
CREATE TABLE public.reminder_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  document_code text,
  kind text NOT NULL CHECK (kind IN ('review_outstanding', 'vault_expiry_90d')),
  channel text NOT NULL CHECK (channel IN ('in_app', 'email_preview')),
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reminder_log_customer_sent_idx ON public.reminder_log (customer_id, sent_at DESC);
GRANT ALL ON public.reminder_log TO service_role;
REVOKE ALL ON public.reminder_log FROM PUBLIC, anon, authenticated;
ALTER TABLE public.reminder_log ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.reminder_preferences (
  customer_id text PRIMARY KEY CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  channel_mode text NOT NULL DEFAULT 'in_app_only' CHECK (channel_mode IN ('in_app_only', 'in_app_and_email')),
  preferred_day text NOT NULL DEFAULT 'monday' CHECK (preferred_day IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.reminder_preferences TO service_role;
REVOKE ALL ON public.reminder_preferences FROM PUBLIC, anon, authenticated;
ALTER TABLE public.reminder_preferences ENABLE ROW LEVEL SECURITY;

-- 4. Vault access log and ephemeral OTP challenges (no personal email stored)
CREATE TABLE public.vault_access_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  auth_method text NOT NULL DEFAULT 'email_otp',
  viewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vault_access_log_customer_viewed_idx ON public.vault_access_log (customer_id, viewed_at DESC);
GRANT ALL ON public.vault_access_log TO service_role;
REVOKE ALL ON public.vault_access_log FROM PUBLIC, anon, authenticated;
ALTER TABLE public.vault_access_log ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.vault_otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vault_otp_codes_customer_idx ON public.vault_otp_codes (customer_id, created_at DESC);
GRANT ALL ON public.vault_otp_codes TO service_role;
REVOKE ALL ON public.vault_otp_codes FROM PUBLIC, anon, authenticated;
ALTER TABLE public.vault_otp_codes ENABLE ROW LEVEL SECURITY;

-- 5. Chat feedback log
CREATE TABLE public.chat_feedback_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL CHECK (customer_id IN ('CU-00442', 'CU-00435', 'CU-01441', 'CU-00436')),
  message_key text NOT NULL,
  rating text NOT NULL CHECK (rating IN ('up', 'down')),
  lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ar')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, message_key)
);
GRANT ALL ON public.chat_feedback_log TO service_role;
REVOKE ALL ON public.chat_feedback_log FROM PUBLIC, anon, authenticated;
ALTER TABLE public.chat_feedback_log ENABLE ROW LEVEL SECURITY;

-- 6. Callback tickets support on public.tickets
ALTER TABLE public.tickets DROP CONSTRAINT tickets_ticket_type_check;
ALTER TABLE public.tickets ADD CONSTRAINT tickets_ticket_type_check CHECK (ticket_type IN ('document_check', 'person_review', 'exception', 'callback'));
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS callback_slot text;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS callback_language text;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS progress_snapshot text;

-- 7. File completion timestamp on customer_reviews for 72-working-hour SLA clock
ALTER TABLE public.customer_reviews ADD COLUMN IF NOT EXISTS completed_at timestamptz;
INSERT INTO public.customer_reviews (customer_id, status, completed_at)
VALUES ('CU-00442', 'open', now() - interval '28 hours')
ON CONFLICT (customer_id) DO UPDATE SET completed_at = COALESCE(public.customer_reviews.completed_at, EXCLUDED.completed_at);
