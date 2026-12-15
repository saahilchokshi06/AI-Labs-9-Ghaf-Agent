# Document setup
- Document setup uses server-only proposals and versions, authenticated transactional decision RPCs, and database-time activation; rule snapshots pin check retries. Why: a different senior officer must decide, Undo cannot expose provisional changes, and display/check rules must agree.
- Setup approval and history reads are filtered and paged on the server. Why: growing activity tables must not be loaded in full.

# Staff actions
- Staff role actions (canPerformAction in src/lib/staff.ts) are re-checked server-side in src/lib/staff.functions.ts, including the second-person rule (taken_by !== actor.id), and disallowed controls are not rendered. Why: hiding buttons is not authorization.

# Linked businesses
- Customer authorization checks business_profiles membership and the customer role; accountId stays the login/staff identity. Why: choosing a business cannot grant access.
- Nickname changes use the transactional rename RPC; uploads and switches use server-derived, retry-safe business activity. Why: browsers cannot forge audit actors or business links.
- Normal and copied files use documents-write.server.ts validation; file-only answers may be reused but company confirmations remain separate. Why: each business gets its own checked file and ticket without changing the evaluator.
- Open officer messages keep slots requested until file registration, not check-log insertion. Why: a failed shared copy must not clear a replacement request.

# Staff Insights
- Insights aggregates run in database SQL through a staff-authorized server function; raw baseline rows, notes and actor identities never reach the page. Why: growing logs remain private and bounded.
- Held-valid block wrappers return a committed structured outcome before the server reports the block; attempt keys deduplicate audit records. Why: an exception in the same transaction would erase the audit.
- Shared upload counts use server-verified source_upload_id only; legacy unknown sources are not inferred. Why: file names do not prove provenance.

# Registered document consistency
- requestedDocumentCounts and isSentBusinessSlot count registered files separately from outcomes; open officer requests make a slot outstanding again. Why: header, chat, progress and business cards must agree without changing document checks.
- Registered uploads drive serialized, retry-safe canonical ticket reopening; merged_into preserves duplicate ticket aliases and all history moves to the canonical ticket. Why: a check without a file must not reopen a ticket or create a second open document ticket.

# Ask the AI (staff)
- askAI (ai-assist.server.ts) builds facts server-side from periodic_review, document_rules and tickets only, drops rows with held_still_valid_and_current_at_review = "Yes" and industry_risk, computes cutoffs itself, lists exact rows in Source, caps answers under 120 words, and replaces any answer using codes, numbers or dates not in the facts with "I don't have that in our data." Why: the prompt alone cannot guarantee no invented values.
- Decision, exception and "are you a person" questions get fixed replies without a model call; every answer writes one ai_activity_log row (server-only). Why: AI drafts, a person decides, and every answer is auditable.
- Model is openai/gpt-6-luna at service_tier "default" with no reasoning shown. Why: user's choice.

# Staff activity log
- activity_log is app-owned, server-only and append-only (triggers refuse UPDATE/DELETE/TRUNCATE); rows are written via logActivity (activity.server.ts) after a successful staff result, and reads go through getActivityLog, which checks the role from user_roles (canViewActivityLog). Why: audit rows must be unforgeable and immutable, and hiding the tab is not access control.
