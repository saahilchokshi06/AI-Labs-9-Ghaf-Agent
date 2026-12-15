# Document check

## Invariant
The imported tables stay read-only. Held-and-current documents are never requested again. No AI, document-content extraction, or automatic acceptance decisions. Only a completed passed-to-officer outcome counts as sent; fixes and handovers do not.

## Decisions before implementation
- **Source of truth:** the server reads the selected customer's periodic_review row and its document_rules row, derives the questions, evaluates the answers, and writes the outcome. Reject browser-supplied rules, outcomes and log fields: hiding controls is not authorization.
- **Dates:** use the current UAE calendar day on the server, not the computer's clock or a fixed demonstration date. Use calendar-month subtraction with month-end clamping for issued_within. Show the actual cutoff date with each failed date rule.
- **Privacy:** keep the selected file/photo only in browser memory for this prototype. Never persist file contents, filenames, personal details or raw answers. This is not a real bank document delivery service; adding secure file storage is outside this request.
- **Scope of access:** retain the four-customer demo allowlist, revalidate document membership and the held/send split on every submission, and deny direct browser access to the new log. This is demo isolation, not customer identity authorization; no real customer use is authorized by this change.

## One clarification required
“Any date after today” conflicts with ordinary future expiry dates and tenancy end dates. Confirm whether the handover rule applies only to issue dates or literally to every date. Keep that part unimplemented until answered.

## Screens and interaction
1. Upload on a Please send item opens Documents with that item selected. Documents also lists the customer's requested items so the user can switch between them and return to Overview.
2. Show valid_rule, issued_within and “Source: Doc07 s3; document_rules”. Select a file or camera photo, then show only the applicable questions:
   - Expiry date for Not expired rules, including TL's 30-day requirement.
   - Issue date when issued_within specifies months.
   - For ADR, choose utility bill or tenancy contract: utility asks issue date (3 months); tenancy asks end date, not utility issue date.
   - Separate Yes / No / Not sure answers for each required signed, board-approved, issuer, latest-version, amendments, pages, named-person or ownership condition in the actual table wording.
   - Language: Arabic, English or Other. Only Other asks whether there is a certified translation.
3. Missing answers keep the form incomplete; no outcome or log is written. Missing or unrecognised rules cannot produce a passed outcome and are surfaced for a person.
4. Submit yields exactly one outcome. Show its status on the item and in Documents; allow replacement and rechecking. Keep English and Arabic copy together and preserve right-to-left layout and Western digits.

## Rule order and wording
1. Any Not sure answer, or a future date under the clarified rule: “A person will review it.”
2. Otherwise, first failing condition: expired; TL with fewer than 30 days left; issued before the allowed month cutoff; tenancy ended; any required No answer; other language without certified translation. Show Fix needed, the rule and the required date where relevant.
3. Otherwise: “We received your [document] and passed it to a service officer.”
4. Add “A service officer also checks every page is clear and the details match your file.” and the requested source below the outcome. No accepted, approved, rejected or refused outcome labels.

Date boundaries: TL exactly 30 days left passes; issue date on the cutoff passes; expiry or tenancy end today is not expired/ended. Use “on or after [date]” for inclusive issue cutoffs rather than suggesting the cutoff day fails.

## Logging and shared state
- Add app-owned document_check_log with server-generated time, customer_id, document_code, outcome and nullable rule_failed, plus a submission key to make retries idempotent. RLS enabled; service access only, with no browser grants or policies.
- Save only the server-derived result. A failed log write must not display a successful completed submission or advance progress.
- Store the latest verified item results in shared customer-scoped app state. Count only passed-to-officer items in sent of Y; Y remains the original Please send count. Replacement fixes/handovers remove that item's sent count. Customer changes clear prototype state; reload resets it, without rewriting historic logs.
- Update chat counts and publish document outcome messages through getReply, without restarting the conversation after each submission. Preserve the exact person/exception handover reply.
- Leave the existing review_log page-fetch behavior unchanged; it is separate from this request.

## Technical implementation
- Add a pure, deterministic rule-question builder and outcome evaluator, with the server supplying today's date and table rules.
- Add validated server functions for question preparation and submission. Re-read authoritative rows, enforce the demo allowlist and requested-document membership, compute the outcome and insert the log before returning a small display-only result.
- Add a focused Documents form and shared check-result state; connect Overview, tracker and ChatPanel to that state.
- Record the architecture rules in AGENTS.md and keep a short roadmap during implementation.

## Separate verification after implementation
- Unit tests for each rule and precedence: uncertainty ahead of fixes; future-date behavior; expired dates; TL 29 versus 30 days; month cutoffs including leap/month-end cases; tenancy; each required No; translation; valid outcome; sent-count and retry rules.
- Verify database columns, grants and RLS after the change.
- Exercise Documents end to end using a demo customer, sample non-personal file and real answers: fix, handover, pass, replacement, progress/chat readback and matching log rows. Test English/Arabic and mobile navigation separately.
- Check preview errors before completion. Do not report real file delivery or real customer authorization as implemented.
