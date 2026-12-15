# Sign-in, customer profile, documents by section, deadline fix

Look stays as it is. No AI. Never "accepted"/"refused"; a person decides.

## Invariants (must not break)
- Imported tables (periodic_review, document_rules, new eligibility tables) stay read-only copies; the app never edits them.
- Every access rule is enforced in the database and on the server; hiding a control is never the control.
- Personal details (name, work email, mobile) live only in the customer's profile; never in logs, tickets, history or chat records.
- Existing logs, tickets, triggers and tests keep working; document date checks keep counting from the upload date.

## Build order (each step verified separately)
1. Sign-in and roles
2. Eligibility data and customer profile
3. Checklist from the profile
4. Documents page with stored files
5. Deadline fix
6. Full check: 1280/640/375px, English and Arabic, dark, larger text

## 1. Sign-in
- /login with Customer and Staff tabs: User ID + password. IDs map to an internal address (cu-00435@demo.ghaf.test); users only see the ID.
- Seed accounts: CU-00442, CU-00435, CU-01441, CU-00436 (profile prefilled from sample data), CU-09001 (empty), SO-01, CO-01, SCO-01; password demo123. Login page lists the IDs only.
- "New customer? Create an account": full name, work email, password; issues the next free ID (CU-09002…) server-side and shows it once.
- Roles in user_roles (customer, service_officer, compliance_officer, senior_compliance_officer); an account-to-ID link table ties each login to its customer or staff ID.
- Customer pages need the customer role, /staff a staff role, else redirect to /login.
- Remove the Demo customer dropdown, the Working as picker and the "no sign-in yet" line. Header user menu: ID, role, Sign out.
- Chat: Sanad uses only the signed-in ID; another ID or company name gets "I can only help with your own application."
- Server functions stop trusting a browser-sent customer or staff ID; they read it from the session.

Trade-off: the current server-only tables stay server-only and server functions check the session, rather than opening them to the browser with row rules. New customer-owned tables (profiles, uploads) get row rules: customer reads/writes own rows, staff read all.

## 2. Eligibility and profile
- New read-only imported tables: eligibility_countries (204 rows: group A–D and payment columns) and eligibility_industries (38 rows: Refused / Higher risk), with provenance; idempotent loads.
- "My profile" becomes the first nav item. Until the profile is complete or confirmed, Overview, Documents, My vault and Next steps are greyed with "Finish your profile first"; Help centre and chat stay open. Lock also enforced on the server.
- Existing customers see prefilled details and "Confirm these details are still correct".
- Five sections (Doc08 v4 numbering), saved one at a time, "Section n of 5": A about you, B business, C licence, D sectors (6.1 tick list), E document-list questions.
- customer_profiles keyed by customer_id with completed_at, confirmed_at. Licence numbers shown as last 4 only, except in the edit field.

## 3. Checklist from the profile (Doc07 s2.2, s2.3, s3)
- Everyone: TL, MOA, SHR, RES, ADR; IDO one per 25%+ owner; IDS one per operator. BNK if bank account = Yes. CGS outside the UAE (free zone counts as UAE). LIC, AML, FIN for a licensed payment or financial firm. FIN, FOD, FML for an investment fund. SOF if a higher-risk sector is ticked. Each code once.
- Documents Ghaf holds that are still valid are subtracted, as now.
- No checklist and only "A person will contact you about your application." when: country of incorporation is not group A or not listed, an owner country (2.10) is group D or not listed, or a refused industry is ticked. Creates an Exception ticket for a compliance officer.
- Higher-risk sector: checklist shown, plus an Exception ticket for the senior compliance officer (Doc07 s2.3).
- Sector mapping where the licence matters (money exchange or remittance, virtual assets, charities): no licence (3.1 = No) counts as refused, licensed counts as higher-risk.
- A profile change that changes the checklist rebuilds it and adds a History entry on the customer's ticket.
- Pure, tested function; the server computes it, never the browser.

## 4. Documents page
- Latest file per checklist document, grouped into six sections (company; business address; owners and operators; bank and financial; licence and compliance; fund). Only applicable sections and slots; heading shows a one-line description and "n of m sent".
- Card: name, latest file name, uploaded at (Dubai time), pages, check result, reason and what to send for Fix needed, review status (Waiting / Checked by a service officer / Decided at compliance review).
- "Not sent yet" with Upload; "We already hold this" with a link to My vault.
- Clicking a card shows a preview of the PDF or image beside its details.
- Replace until a service officer has checked it; customers cannot delete.
- Private storage bucket, files under customer_id/…; document_uploads holds metadata with replaces_document_id. Customers see only the latest; staff see all versions. Uploads from Overview or chat appear here at once.
- Files are untrusted: type and size checked on the server, PDF and images only, served through short-lived signed links.
- Rule update: AGENTS.md "never store file contents" changes to private storage with these limits.
- Staff Find customer: clicking an ID opens a read-only profile plus that customer's Documents page.

## 5. Deadline fix
- New app-owned demo_review_dates per customer: opened = today - 5 days, due = today + 30 days, computed when read so they never fall into the past. periodic_review is not changed.
- The customer view never shows a deadline before today.

## Technical details
- Auth: email/password enabled, auto-confirm on (synthetic addresses cannot receive mail), so password reset by email will not work; stated on the login page.
- has_role security-definer function; profile/upload row rules use (select auth.uid()).
- Tests: checklist builder (each rule, each eligibility outcome, the licence mapping), ID mapping and next free ID, profile lock, latest-file selection, deadline never in the past.

## Not in this change
- Overview redesign (next prompt), AI connection, price changes.
