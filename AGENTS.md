<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Fixed chat replies go through `getReply` in src/lib/chat.ts. A signed-in customer's free text goes to `askNabat` (src/lib/nabat*.ts): rules in code first (other customer, person, exception, more than 3 questions in one message, decision, more than 5 AI answers in a minute), then Gemini, then `guardNabat`. An answer that fails a check, or no answer, shows the getReply text. The public home page chat never calls the AI. Why: the AI explains, a person decides.
- Nabat, file reading and staff "Ask the AI" call Google Gemini through src/lib/gemini.server.ts with the team's own key, secret `GEMINI_API_KEY` (optional `GEMINI_MODEL`). Team 9 chose its own key here, so none of them use Lovable's gateway. Every answer to a customer or officer passes `brokenRule` in src/lib/ai-guard.ts; src/test/ai-guard.test.ts holds the wrong answers it must block. Never import gemini.server.ts in browser code. Why: the key must never reach a visitor.
- File reading (src/lib/file-reading*.ts) reports clarity and dates only; `guardReading` decides what may be used, the customer confirms every date, and passports and Emirates IDs never go to an outside AI (`AI_HOST`). Every AI call writes a row to ai_activity_log, has a daily limit, and stops with the senior officer's AI switch. Why: no log, no answer.
- UI copy lives in src/lib/i18n.ts (en/ar); layout uses logical classes (ms/me/start/end) so RTL flips automatically.
- Language lives in app-state; getMyAccount determines login and role, and business_profiles authorizes the active business in route search. Why: a business picker cannot grant access.
- public.periodic_review is an imported, read-only copy of periodic_review.csv; the app never edits its source columns. Why: the bank's system is the source of truth.
- The browser has no access to periodic_review; reads go through getReviewRows (src/lib/review.functions.ts), which selects display columns only. Why: industry_risk must never reach the screen, and hiding it in the UI is not enough.
- The held/send split lives in splitReview (src/lib/review.ts), tested in src/test/review.test.ts. Why: one rule shared by the card, progress bar and chat.
- Re-imports upsert on (customer_id, document_code). Why: imports must be idempotent.
- public.document_rules is a read-only copy of _required_documents_rules_Doc07.csv, server-only (no browser grants); getReviewRows joins it on document_code. Why: same source-of-truth and access rule as periodic_review.
- Held = ghaf_holds_document AND held_still_valid_and_current_at_review both "Yes" (splitReview). Why: review-prep step 2.
- public.review_log is app-owned, server-only; getReviewRows writes one row per fetch from its own split. Why: the browser must not be able to forge log entries.
- Handover requests (Talk to a person, exception or more time via isExceptionRequest) reply only "A person will review it." in getReply.
- Document checks derive questions and outcomes from the shared live rule resolver in a pure evaluator; the server revalidates demo customer/document membership and computes the UAE calendar day. Why: browser-supplied rules, dates and outcomes cannot determine a logged result.
- document_check_log is app-owned and server-only, with idempotent submission keys and answer fingerprints; never store raw answers there. Why: retries must not duplicate or rewrite outcomes.
- Latest document results live in customer-scoped app state; registered files count as sent unless an officer asks for a replacement, and chat result messages pass through getReply. Why: sent counts describe file delivery, separately from document outcomes.

- CustomerPage shares the customer shell across Overview, Next steps and Help centre routes; page handover actions share one callback and replies go through getReply. Why: navigation must preserve verified document results and consistent replies.

- Handover logs are server-only and event-key idempotent; fixed phrases are allowlisted and arbitrary free text is withheld. Why: audit records must not persist personal identifiers or trust browser-generated summaries.
- New person document-check inserts create handover records via a database trigger in the same transaction; render/replay never logs. Why: logging failures and retries must not leave unlogged or duplicate outcomes.
- Layout: flex/grid children get min-width 0 and text wraps anywhere (src/styles.css base); buttons grow in height, never fixed height; sizes in rem. Why: no overlapping or cut text at 200% zoom or 375px.
- Below xl, chat opens in the Drawer bottom sheet; xl keeps it sticky right. Why: Team 9 spec.
- Team 9 tables (demo_customers, fix_guides, reminder_log, reminder_preferences, vault_access_log, vault_otp_codes, chat_feedback_log) are app-owned and server-only; Vault verifies a 6-digit OTP server-side without storing emails, and reminders enforce Doc06 limits (1/week, max 3) server-side. Why: privacy and server-enforced rules.
- Staff tickets, ticket_history and customer_reviews are app-owned and server-only; triggers create tickets from passed document checks and handovers in the same transaction, and seeded demo tickets are marked origin = 'seed'. Why: no lost or duplicate tickets, and imported tables stay read-only.

- Sign-in: Supabase email/password with internal addresses from the user ID (accountEmail); public sign-up is off, new customer IDs are issued server-side (registerCustomer, next_customer_id). Why: users only ever type an ID, and nobody can claim a staff ID.
- Every server function uses requireSupabaseAuth plus requireCustomer/requireStaff (src/lib/viewer.server.ts); customers need business membership and staff need their own actor ID. Why: a route gate protects pages only.
- The document checklist comes from customer_profiles via the pure evaluateEligibility (src/lib/checklist.ts) and the read-only eligibility_countries/eligibility_industries tables; review.server.ts builds every customer's rows from it. Why: one rule for Overview, Documents, checks and handovers.
- Uploaded files live in the private customer-documents bucket under customer_id/code/slot/; document_uploads keeps every version (replaces_document_id), the server sniffs real type and size, and customers get signed links to the latest file only. Why: files are untrusted and earlier versions are for staff audit.
- Demo review deadlines come from demo_review_dates (offsets from today, Dubai), never periodic_review.review_due_date. Why: imported dates stay as given and a deadline is never in the past.
- Counts on every screen come from getMyDocuments slots. Why: one count.
- Doc08 5.3 (sanctioned_links) tick → referral ticket. Why: Doc07 s2.3.
- Language saved on account_links.ui_language. Why: survives reload.
- Public / and /documents; customer review at /review. Why: no review data for signed-out visitors.
- Locked profile: getReply gives only the profile prompt, handovers still work. Why: no counts without a checklist.

- Document setup and linked-business architecture are recorded in src/lib/AGENTS.md and src/components/ghaf/AGENTS.md.
