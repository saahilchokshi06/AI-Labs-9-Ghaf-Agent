# Three fixes: empty review, status and handover logging

## Invariants
- No AI. Imported fields remain read-only; only passed-to-officer documents count as sent.
- No promises of timing, document acceptance or a completed review.
- The browser cannot write handover logs directly or choose what the app checked or concluded.
- Never persist personal identifiers, uploaded files, filenames or raw document answers.

## 1. Nothing requested
For CU-00442, and any loaded review with zero requested documents:
- Tracker headline: **Nothing to send.**
- Progress label: **We already hold everything we need**.
- Pill: **With us**; current step: **Officer check**.
- Please send: **Nothing to send. We already hold everything we need.**
- Hide the sent-count label and percentage; do not display “0 of 0” or “100%”.
- Keep the missing-review and loading/error states separate from this state.

## 2. Check my status
Keep replies in getReply, with English and Arabic copy in the shared copy file:
- Requested documents: **You have sent [n] of [Y]. A service officer checks each document you send.**
- Nothing requested: **Nothing to send. A service officer and a compliance officer now do the review.**

## 3. Handover records
Create app-owned, server-only **handover_log** containing time, customer_id, nullable document_code, user_words, app_checked and app_told_user, plus an event key for retry safety.

Record one event for:
- Chat’s Talk to a person button.
- Next steps and Help centre handover buttons.
- Free-text requests already identified as exceptions or more time.
- Every newly submitted document check whose outcome is person.

The customer-facing handover response is only **A person will review it.** (translated in Arabic). Remove the appended officer explanation and source from person-outcome messages in Documents, Overview and chat; retain them for other outcomes.

### Privacy decision and trade-off
Keep exact button wording and recognized fixed request phrases. For arbitrary free text, store **[Free text withheld for privacy]**, not the original words. For document checks, store **[Structured document check; no free-text message]** and a safe rule-failure summary, never raw answers.

This deliberately does **not** retain every user's exact words. Without AI or a verified anonymization service, names and other identifiers cannot be reliably removed by pattern matching. The log must not silently claim withheld text is an exact transcript.

### Reliability and failure behavior
- A distinct tap or submission receives a distinct event key; retrying that event does not duplicate it.
- Reloading pages, switching language, restarting chat and replaying document results do not create handover events.
- Document-person logs are saved atomically with their document-check logs, including safe failure reason and evaluated day.
- If saving a handover fails, do not claim it was recorded. Show a retryable save error; after successful saving, show only the handover reply.
- No historical backfill: existing records cannot reconstruct the user's words reliably.

## Technical approach
- Keep existing prototype access model; add no sign-in or new roles. Restrict server operations to the existing demo-customer allowlist and validate document membership.
- Database RLS enabled, browser privileges revoked, server role explicitly granted access.
- One shared server-side logging helper for chat/page requests; determine checked/told summaries on the server.
- Use a database trigger on new person-outcome document-check records to save the corresponding handover in the same transaction. Do not modify imported tables.
- Extend the existing shared page handover action rather than logging when chat messages render.

## Verification (after implementation)
- Tests for zero-request state, both status variants, person-only replies, safe text handling, event-key retry behavior and document-person logging.
- Browser checks with CU-00442 and a customer with requested documents; chat, both page buttons, a more-time request and a person-outcome document check.
- Read back handover_log to verify one row per event, correct customer/document, safe summaries and no replay duplicates.
- Verify browser roles cannot read/write handover_log; check mobile, Arabic and current build logs.