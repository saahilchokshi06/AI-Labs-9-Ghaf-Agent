# Several businesses for one customer login

Keep the current look and existing features. Add linked businesses, isolated business views and explicitly shared uploads. No AI.

## Confirmed choices

- CU-00442 is the demo login for CU-00442, CU-00436 and CU-00435. Other existing customer logins keep their own business.
- Retire only the two existing test-only FIN and SOF extra requests for CU-00436. Keep their history and sample upload.
- Customers can change business nicknames, not business details, from Your businesses.
- Every business keeps its own documents, checks, messages, review, tickets and vault. Sharing a new file requires explicit selection.

## Current access model

The inspected customer guard permits only the customer ID equal to the signed-in account ID. The current profile, upload and private-folder policies also use that single account ID. The app state selects the same ID for customer screens.

These checks must all move to verified business membership together. A dropdown alone cannot safely enable this feature.

The two test requests are identifiable by their CU-00436 business ID, FIN/SOF codes and demo proposal reasons; SOF also has a recorded sample submission. Retirement must not erase that submission or its history.

## What stays unchanged

- Sign-in, staff roles, second-person decisions and existing accounts.
- Imported review, document and eligibility tables remain read-only.
- Document checking order, supported rules, outcome wording and eligibility decisions.
- Existing customer/profile privacy restrictions, internal-note restrictions, upload validation and private storage.
- Existing logs, tickets, staff pages, dark theme and larger-text controls.
- Short English and Arabic text, Western digits, RTL and the unchanged first chat disclosure.

## Build order

### 1. Membership and access

Create `business_profiles` with `user_id`, `customer_id`, `nickname` and `added_at`, unique per user/business pair. Membership links are server-owned; customers cannot link themselves to arbitrary businesses or edit customer IDs.

Backfill one business membership for every existing customer account. Add the three selected memberships to CU-00442 without removing CU-00436 or CU-00435 from their existing logins. Give new customer registrations their own first membership.

Update the shared customer guard to require both a customer role and membership in the requested business. Review every customer server function and database function using the old single-account assumption, including review, profile, documents, requests, checks, messages, reminders, callbacks and vault.

Update profile/upload/private-folder access rules to the same membership boundary while retaining staff access where it already exists. Customers may read only their memberships; nickname writes are validated server-side. No anonymous access or customer-created memberships.

Add an app-owned business activity log. The server supplies the acting user, business ID and timestamp. Uploads, actual business switches and nickname changes create retry-safe entries without storing names, messages or file contents in the log.

### 2. Retire the demo-only requests

Add a nullable retirement marker to extra requests and exclude retired requests from active request reads. Mark only the two identified test requests retired, preserving their proposals, decisions, activity, checks, tickets and stored files.

Do not undo their approval batch, which could affect other items. Confirm CU-00436's real slot-based count after retirement; investigate any discrepancy rather than hard-coding 3 or changing imported rows.

### 3. Your businesses

Add a customer page with one card per linked business:

- Nickname, defaulting to the legal name.
- Business type and customer ID, always visible even for identical names.
- Review status: In progress, With us, Nothing to send or Complete.
- The outstanding document count from the existing slot-aware document source.
- Open and an accessible pencil control to edit the nickname.

Sort by outstanding count descending, with a stable customer-ID tie-break. A nickname edit affects only this login's label, not the legal name or another login's label.

After sign-in, multiple-business customers land here; single-business customers go directly to their existing customer destination, including the profile prompt when needed. Preserve locked-profile and referral handling without inventing document counts.

### 4. Switch businesses safely

Add Business: [nickname] to the customer top bar, with all linked businesses and All businesses.

Carry the selected business in navigation so reloads and links retain it. Validate it on the server before showing data. Reject an unlinked ID rather than silently displaying another business.

Switch Overview, tracker, profile, Documents, My vault, Next steps, Help centre context and chat together. Key data requests by business ID, clear transient state and prevent delayed responses from the previous business appearing in the new one. Reset chat with its existing first message. Record a switch only after membership validation; do not log ordinary renders as switches.

### 5. Explicitly send a file to several businesses

During an upload, offer checkboxes only for other linked businesses that currently need the same document code. Show nickname, business type and customer ID so identical names remain distinguishable. Where multiple owner/operator slots exist, make the target slot explicit.

Require confirmation of the applicable questions for each business. Reuse only suitable file-related answers; never assume company-specific matches or different rule requirements are identical. The existing server evaluator checks each business against its own live rules.

For each selected business, create a separate private file copy, submission key, check result, upload record and ticket. Link to a ticket already produced by the existing triggers rather than creating a duplicate. Shared submissions must have their own business-scoped ticket even when their result differs from the first business, without changing the result itself.

Revalidate membership, requested document/slot and replacement eligibility for every target before writing. Show separate outcomes and any failed targets clearly; retries must not duplicate successful copies, checks, tickets or activity. Never reuse a document merely because Ghaf holds it for another business.

### 6. Staff links

Find customer shows Same login also holds with linked customer IDs that open the existing customer view. Deduplicate IDs when a business has several linked logins. Staff roles retain their existing permissions, and every ticket continues to identify its business customer ID. Do not expose login credentials or personal profile details in the linking text.

### 7. Checks

Keep and run all existing tests. Add focused tests for membership enforcement, single/multiple-business destinations, sorting, duplicate names, nickname permissions, request retirement, state isolation and shared-upload eligibility/idempotency.

Verify the running app:

- CU-00442 sees three cards after sign-in.
- CU-00442 shows Nothing to send; CU-00436 shows 3 to send after the identified test requests retire.
- Switching refreshes every business view and restarts chat; reloads preserve the business.
- CU-01441 cannot read or write any of those three businesses through direct requests, file paths or previews.
- Sharing an eligible ID from CU-00436 to CU-00435 produces separate copies, outcomes and tickets.
- Messages, uploads, vault access and held documents never leak between business views.
- Nickname edits and successful uploads/switches are logged once.
- Existing single-business customer and staff flows still work.

Check English and Arabic at 1280, 640 and 375px and at 200% zoom, including dark theme and larger text. Cards stack without overlap or ellipsis. Fix any build errors and keep all relevant tests passing.

## Technical details

- Use Lovable Cloud for additive migrations and private file copies; regenerate generated types through the platform tools.
- Index membership by user/business and business/user for customer access and staff linking. Use RLS and server-side membership checks, not a browser-selected identity.
- Keep the account's login ID and staff identity separate from the active business ID. The business switcher never changes the authenticated user or role.
- Keep customer data cached by business ID and discard stale cross-business callbacks.
- Use server-only helpers behind authenticated server functions. Extend database helpers that currently depend on `my_account_id()` with explicit membership checks; do not weaken them to allow arbitrary customer IDs.
- Keep uploaded bytes private and validate real type, size and target membership for copied files as well as ordinary uploads.
- Separate storage writes from database transactions with explicit retry/partial-failure handling; do not promise an all-or-nothing storage transaction.
- Log server-derived actions using idempotency keys. Retired request history remains available to staff.

## Before implementation

Bookmark the current version and approve the plan. The app and its stored data have not been changed for this feature.