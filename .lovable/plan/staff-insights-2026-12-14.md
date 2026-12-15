# Staff ticket desk, ticket page and resolutions

## Invariants
- Imported tables (periodic_review, document_rules, eligibility_*) stay read-only.
- Sign-in, roles, RLS and the server checks on role, status and the second-person rule stay; every resolution is re-checked on the server.
- Customers see only the message the officer sends: never internal notes, flags or check results.
- Customer messages never say accepted, approved, rejected or refused.
- Officer messages and notes are stored as written (your choice).

## 1. Ticket list
- One row per ticket, about 56 px high: flag dot + Ticket · Customer (business name, ID in grey) · Document (code + short name) · Status pill · Waiting · Owner · small "Take it" (unassigned only).
- 7 statuses: New, In progress, Waiting on customer, With compliance, With senior compliance, Returned, Closed. Existing tickets are mapped to these; nothing is deleted.
- Waiting counts working days (Mon–Fri): amber from 3, red from 5 (Doc07 s4).
- Type shown as an icon with a tooltip; Registered and Reminders move to the ticket page.
- Fixed column widths, ellipsis plus tooltip; cards below 900 px. Search, filters and CSV stay; the customer filter lists every customer.

## 2. Ticket page /staff/tickets/:ticketId
- Header: ID, status, type, customer, waiting, owner, Take it / Release, Back.
- Main area: a tab per document, large preview with page thumbnails and zoom, Versions link. Exception tickets show the request and reason instead.
- "Automated pre-check: a person decides": Right type and Valid and current come from the logged check (with rule, cut-off date, Doc07 s3). Readable, Matches the form and Language show "?" with "A person checks this" when the app had no answer to check. Flags are listed.
- Sidebar: progress line, checklist in the 6 sections with one state per item and an "x of y ready" count, profile summary with a Higher-risk badge, contact (language, reminders x of 3, last message), and the History timeline. The separate History tab is removed.

## 3. Resolution
- Only the outcomes the role may use (Doc07 s7), with a reason picker and a message pre-filled in the customer's language, which the officer can edit, plus a preview and a separate internal note.
- On Send, the server checks the role, status and second-person rule, updates the status, writes History (action, outcome, reason, message, note, staff ID, time) and stores the customer message.
- Mapping: pass to compliance → With compliance; new file → Waiting on customer; hand to compliance → With compliance; return → Returned; accept → Closed; allow or do not allow exception → Closed (reason required).

## 4. Customer side
- On Documents, the document's card shows the officer's message and a "Send a new file" button (which replaces the file, as now).
- On Overview, one notice: "Ghaf has a message about n document(s)", linking to that card.
- When the customer uploads the new file, the same ticket goes back to New ("Received, waiting check") and History records it, inside the same transaction.

## 5. Small customer fixes
- New customers see "application" wording in the banner, the progress steps and the browser tab title.
- The step-by-step card counts slots: "Document 1 of 8".

## Held until you answer
- The "Kuwait: senior compliance approves" badge.

## Technical details
- Migration: ticket_messages table (ticket_id, customer_id, document_code, reason_key, body, lang, sent_by, created_at, superseded_at). Server-only, plus a policy so customers can read their own unsuperseded messages through a server function. Internal notes go only in ticket_history.detail / a note column, never in ticket_messages.
- Status remap as an UPDATE backfill of tickets.status in the same migration. canPerformAction is extended with outcomes per role, and tests are added for each role's allowed outcomes and status mapping.
- The upload trigger on document_uploads reopens the open ticket for that customer and document.
- Message templates per reason (en/ar) live in a pure, tested module; dates come from the logged check's cut-off date.
