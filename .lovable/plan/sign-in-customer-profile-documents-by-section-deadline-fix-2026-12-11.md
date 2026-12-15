# Staff Insights

## Goal
Replace “Why this matters” with an Insights page for every staff role. Keep the current look, sign-in, permissions, document checks, decisions and existing logs. No AI. Every displayed number comes from a table or log and has a source.

## Verified data
The three uploaded files contain:
- `baseline_applications.csv`: 1,012 applications, including 874 with status “Sent”.
- `baseline_document_requests.csv`: 420 requests concerning 262 distinct applications.
- `baseline_document_register.csv`: 6,825 documents, including 6,405 with `check_result = Accepted`.

The uploaded primary IDs are unique, and every request/document application ID matches the applications file. The live periodic review table confirms 3,340 held-valid documents on the request list out of 5,529 rows. All three requested baseline figures therefore match.

The reasons also match the brief: 153 unreadable, 106 issued too long ago, 75 wrong document, 60 expired, 22 pages missing and 4 name mismatches. The requests include additional document codes beyond the examples in the brief; show these too, rather than omit source data.

The existing staff screen has the “Why this matters” section. Tickets, ticket history, checks, document setup activity and shared uploads provide the live sources. There is no blocked-request table. The current proposal function rejects held-valid requests by raising an error, so a log inserted in that same failing transaction would not survive.

## 1. Read-only baseline imports
- Create server-only `applications`, `document_requests` and `document_register` tables in Lovable Cloud, preserving every supplied column and value.
- Add source-file/import metadata, primary keys and indexes for application/document joins.
- Import 1,012, 420 and 6,825 rows respectively, without changing existing imported tables.
- Do not grant browser access or app editing access. Staff can see aggregate results through an authenticated staff-only function, not raw imported rows.
- Recheck row counts, unique keys, links and all baseline totals after import.

## 2. Record future blocked extra-document requests
- Add an app-owned, server-only blocked-request log with an idempotent attempt key, customer/document, actor role, time and fixed reason. Do not store typed notes, customer personal details or officer names.
- Record only new, authorised attempts that the server verifies are blocked because Ghaf holds a valid copy. Start at zero when enabled; no historical backfill.
- Return a structured blocked result after saving the log, rather than roll back the transaction with an exception. Keep the existing customer-facing blocking message and do not create the rejected proposal/request.
- Check both proposal and approval paths for the held-valid safeguard. Preserve role checks, second-person decisions, delayed activation and Undo. Retries of one attempt count once.

## 3. Shared filters and calculation rules
- Date range defaults to the last 30 Dubai calendar days; add document code and ticket type filters in the URL.
- Apply the filters consistently to all live cards, charts and exports. Count distinct entities for rates, not repeated history rows.
- Label historical references “Baseline · onboarding” or “Baseline · periodic review”. They remain fixed historical comparisons when the live date range changes, so the requested baseline figures do not disappear because the source files are from 2025. A document filter can narrow the historical figures where the source supports it; ticket type has no historical equivalent and does not change the reference.
- Show explicit denominators and “No matching records” for empty counts. If a rate has no eligible denominator, show “Not in our data”, never an invented percentage.
- Use each event's own recorded time: checks by check time, request/decision activity by event time, uploads by upload time, and closed-ticket duration by closure time. Queue cards use tickets registered in the selected range and their current state; label them accordingly.

## 4. Dashboard sections
### Three KPI cards
1. **Held valid documents asked for again:** baseline 3,340 of 5,529; Now shows verified blocked attempts, clearly labelled “Blocked attempts”, with zero issued requests as the target. Never describe a blocked attempt as a request sent to a customer.
2. **Customers asked to send a document again:** baseline 262 of 874 sent applications; Now is distinct customers whose filtered tickets reached `waiting_on_customer`, divided by distinct customers with filtered tickets. Read history as well as current status.
3. **Officer agreement with passed documents:** reference 6,405 of 6,825; Now is app-passed document tickets with an explicit positive officer/compliance decision and no request to send again, divided by app-passed document tickets with a recorded assessment. Pending tickets do not count as disagreement; a seeded closed ticket without a decision is not proof of agreement.

### Queue health
- Open tickets by translated status and age: 0–1, 2–3, 4–7, 8+ calendar days.
- Oldest open ticket: ticket code and days open, linking to its existing detail screen.
- Median calendar days from registration to recorded closure. Use recorded closure events/decision times, not a later generic update time.

### Why we asked again and by document
- Map existing `rule_failed` codes into type, readability, validity/currentness, file match and language without changing the evaluator. Keep an “Other recorded check” group for codes that cannot honestly fit.
- Show the six imported baseline reasons alongside live fix-needed counts, with the source labels.
- Show baseline requests and live send-again requests by document code, including all codes present in the sources.

### Approvals and setup
- Second-person returns divided by recorded second-person decisions, supporting both existing ticket action paths.
- Extra-document proposals: proposed, approved, returned and newly blocked attempts.
- Rule proposals: proposed, approved, returned; show single versus bulk decisions and honour Undo/activation in the live state.
- Count source upload actions copied to another business through “Also send to”, using verified shared-upload records; do not count each destination copy as a new source upload.

### Fair treatment
- Side-by-side fix-needed and handover rates by the check's recorded response language, English and Arabic. Denominator: filtered checks in that language.
- Label these as descriptive comparisons, not evidence that language caused an outcome. No nationality or owner-based grouping.

## 5. Presentation and exports
- Preserve Ghaf styling, short English/Arabic text, RTL, dark theme and larger-text support.
- Use accessible horizontal bars with counts on each bar and a source on every card.
- Each chart's “Download CSV” exports exactly its currently displayed filtered values and filter context, not raw private records.
- Show no staff names, officer notes, industry risk, screening data, risk ratings or reasons for a review cycle.
- Stack cards on narrow screens, wrap full labels without ellipses, and retain usable tap targets.

## Technical details
- Use additive migrations through the migration tool, RLS and least-privilege grants; keep all new baseline/log tables server-only.
- Compute aggregates in authenticated staff-only server functions and database queries. Return only aggregate DTOs plus the ticket code/link for the oldest-ticket card.
- Avoid loading growing history tables in full into the browser or server memory; aggregate in the database with appropriate indexes and bounded responses.
- Keep calculation helpers and CSV generation testable outside the page. Record architectural rules in AGENTS.md.
- Reuse existing staff navigation and ticket links. Extend route search validation for Insights filters without disturbing document setup filters.

## Checks before completion
- Verify exact imported counts and the three all-document baseline ratios.
- Test date/document/type filtering, rate denominators, retry-safe block logging, transaction persistence, permission denial and unchanged document decisions.
- Test ticket histories that move through waiting/return/approval, pending assessments, undone setup decisions, shared-upload retries, age buckets and median duration.
- Exercise all staff roles, ticket links and real CSV downloads in the browser.
- Check 1280, 640 and 375px, English/Arabic, dark theme, larger text and 200% zoom-equivalent layout.
- Run the existing test suite and resolve the latest build checks. No publishing or baseline imports until the plan is approved.
