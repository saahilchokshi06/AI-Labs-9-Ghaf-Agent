CREATE TABLE public.document_rules (
  document_code text PRIMARY KEY,
  document_type text,
  who_sends_it text,
  valid_rule text,
  issued_within text,
  source text,
  source_file text NOT NULL DEFAULT '_required_documents_rules_Doc07.csv',
  imported_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.document_rules TO service_role;
ALTER TABLE public.document_rules ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.document_rules IS 'Imported read-only copy of _required_documents_rules_Doc07.csv';
INSERT INTO public.document_rules (document_code,document_type,who_sends_it,valid_rule,issued_within,source) VALUES
('TL','Trade license or certificate of incorporation','Every applicant','Not expired, with 30 days or more before it expires','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('MOA','Memorandum and articles of association','Every applicant','The latest version with all amendments','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('SHR','Register of shareholders or ownership chart','Every applicant','Shows every owner of 25% or more','12 months','Doc07 Eligibility and document policy, section 3 (In effect)'),
('RES','Board resolution or power of attorney for the account','Every applicant','Signed, and names each person who may operate the account','12 months','Doc07 Eligibility and document policy, section 3 (In effect)'),
('ADR','Proof of business address: tenancy contract or utility bill','Every applicant','A tenancy contract must be in force','3 months for a utility bill','Doc07 Eligibility and document policy, section 3 (In effect)'),
('BNK','Bank statements for six months','Every applicant that holds a bank account','All pages of each month','2 months','Doc07 Eligibility and document policy, section 3 (In effect)'),
('IDO','Passport or Emirates ID of each owner of 25% or more','Every applicant','Not expired','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('IDS','Passport or Emirates ID of each person who may operate the account','Every applicant','Not expired','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('CGS','Certificate of good standing','Businesses incorporated outside the UAE','Issued by the company register','6 months','Doc07 Eligibility and document policy, section 3 (In effect)'),
('LIC','License from the financial regulator','Licensed financial firms','Not expired','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('AML','Anti-money laundering policy','Licensed financial firms','Approved by the firm''s board','24 months','Doc07 Eligibility and document policy, section 3 (In effect)'),
('FIN','Audited financial statements','Licensed financial firms and investment funds','Signed by the auditor','18 months','Doc07 Eligibility and document policy, section 3 (In effect)'),
('FOD','Offering document of the fund','Investment funds','The latest version','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('FML','License of the fund manager','Investment funds','Not expired','No limit','Doc07 Eligibility and document policy, section 3 (In effect)'),
('SOF','Statement of the source of funds, with the main customers and suppliers','Businesses in a higher-risk industry','Signed by an owner or director','6 months','Doc07 Eligibility and document policy, section 3 (In effect)');