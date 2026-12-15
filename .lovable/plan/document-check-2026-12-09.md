# Document setup

Add staff-controlled document proposals and second-person decisions, keeping the current look and every existing feature. No AI.

## Your choices

- Staff choose supported checking rules and issue-age limits; they cannot invent new checking logic.
- Compliance officers and senior compliance officers can propose. Only a different senior compliance officer can approve or return a proposal.
- Decisions have a 10-second Undo window before customer-facing changes become live.
- English and Arabic customer-facing reasons and changed rule text are required before submission.

## What stays unchanged

- Imported document, review and eligibility tables remain read-only.
- Sign-in, roles and customer isolation stay in place. Permissions are checked on the server, not just by hiding controls.
- Existing document check order, outcomes, eligibility, upload storage, ticket flows and logs remain unchanged. Approved proposals supply supported rule values to the existing checker; they do not change how it decides.
- Held, valid documents stay reused. No customer sees staff notes, approver names, risk fields or the words accepted, approved, rejected or refused.
- Existing customer screens retain their current look, short text, English and Arabic support.

## Build order

### 1. Verify and add the proposal records

Before changing anything, inspect the live table definitions, grants, policies and relevant rows. Confirm the supported rule values and the held-document test cases from the actual data. Check all document-rule readers so the screen and the server checker cannot use different versions.

Add separate app-owned records for proposals, versioned rules, approved customer requests, decision batches and activity entries. Preserve the imported tables and existing data. Every proposal records its author, role, document, original version, proposed values, bilingual text, Doc07 section, reason and time.

### 2. Document setup on the Staff desk

- Every staff role can read document code, name, who sends it, validity rule, issue-age limit and source.
- Compliance and senior compliance officers can choose **Propose a change**.
- Rule inputs use only supported options; require the reason, Doc07 section and both language versions before submission.
- Show **Pending approval**. Nobody edits the imported row directly.
- Each row has **History** with previous versions, effective times and decision activity.

### 3. Extra document requests

Add **Ask for another document** on Find customer for both proposing roles. Choose an existing document and provide the customer reason in both languages.

Check the original review flags on the server. If both held flags are Yes, block with: **We hold a valid copy. Doc07 s6: we use it again.** Repeat this check when deciding and when exposing a live request, so a held document cannot be requested later.

Otherwise create a pending extra-document proposal with the Doc07 s7 source. It changes nothing for the customer until a different senior officer decides and the Undo window expires. Prevent duplicate active requests for the same customer and document; keep existing owner/operator slot counts intact.

### 4. Senior approvals and safe Undo

Add a senior-only **Approvals** tab for document setup decisions without replacing the existing ticket approval views.

- List pending items oldest first, with type, customer ID where relevant, document, change, reason, author and date.
- Filter by type, document, author and date range.
- Self-proposed rows show **You proposed this**, with no selectable checkbox or decision controls.
- Single and bulk approval/return require a reason. Bulk actions first show every selected item in a confirmation.
- **Select all** includes only eligible filtered rows.
- Validate every selected item before making the batch decision. Stale versions or ineligible items leave the batch unchanged and show a short explanation.
- Show **Approved n items** or **Returned n items** with **Undo** for 10 seconds. During that window the old customer rules and checklist remain live.
- Undo is checked against server time, restores the pending items and leaves a separate audit entry. It never deletes history.
- Customer reads recognise a decision only after its effective time. No browser timer or background job determines activation. The staff countdown is presentation only.

### 5. Customer updates after activation

Use one live rule resolver for customer lists, form questions, server checks and the staff pre-check display. Fall back to the imported rule when no approved version is effective.

- Merge effective extra requests into the checklist without duplicating an existing item or asking for a held valid document.
- Show a **New** badge and the reason in the customer's chosen language. Opening the document changes it to **Pending**; sending a new file removes it. Save these transitions on the server so reloads preserve them.
- Update the Documents list, Overview, tracker and chat from the same slot-aware checklist.
- Add the short chat message **We need one more document from you: [document name]. [reason]** once per newly effective request, through the existing getReply seam. Reloads must not duplicate it.
- Rule changes affect only documents still to send; held valid documents and already-sent results keep their prior meaning.
- Refresh the relevant screens after activation and Undo, and when customers return to the page.

### 6. Logs and checks

Every proposal, approval, return, activation/extra request and Undo has an activity entry with actor, role, Dubai time, change, reason and single/bulk marker. A bulk decision on three items creates three item-level decision entries with the shared reason. Retries must not duplicate entries.

Keep existing tests and add tests for:

- supported rules only and both languages required;
- author/role permissions and no self-decision for single or bulk actions;
- no effect before 10 seconds, activation afterward, valid Undo and expired Undo;
- stale proposals, duplicate requests and retry-safe logging;
- held valid copies blocked, including CU-00442 trade licence;
- effective rules matching between displayed questions and server evaluation;
- extra request counts and New → Pending → sent, including reloads;
- unchanged held/sent documents and customer privacy boundaries.

Exercise the full approval and customer flow in the running app, including CU-00436. Check English and Arabic at 1280, 640 and 375px, larger text and dark mode. Run all existing tests and resolve any new build errors.

## Technical details

- Add server-only, app-owned tables with RLS and minimal grants; confirm the live schema before choosing exact migration fields.
- Use transactional database operations for batch decisions, second-person checks, Undo and per-item audit writes. Requests cannot forge an actor or an effective time.
- Use a server-owned effective timestamp to resolve activation on reads. Lock or revalidate affected proposal/version rows to avoid competing approvals.
- Add client-safe schemas and pure proposal/effective-version helpers, server-only data helpers and authenticated server functions following the existing project conventions.
- Route setup tab filters through URL state. Invalidate the affected staff and customer query keys after writes; preserve existing ticket navigation.
- Pin the rule version used for a new check so a retry cannot switch rules or rewrite an earlier outcome.

## Before implementation

Bookmark the current version, then approve the plan. No app or database changes have been made for this feature yet.