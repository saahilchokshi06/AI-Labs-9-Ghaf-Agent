# Ask the AI (staff only)

## What staff get
- An "Ask the AI" box (text field + Send) on the ticket page and on Find customer. Staff screen only.
- Each answer is labelled "AI draft", ends with "Source:" (table, rows or counts used, Doc07 section).
- Under a draft request: "Copy" and "Use as customer message". The ticket page has no field named "What the customer should send"; the button fills the existing "Message to the customer" box, which the officer edits and sends as today. The AI never sends.

## Rules (enforced on the server, not only in the prompt)
- Fixed replies, no model call: decision words (accept, refuse, approve, return, change a rule, close) → "A compliance officer decides this."; exception or more time → "A senior compliance officer decides this."
- The server builds the facts from periodic_review, document_rules, tickets, document_check_log, handover_log, the activity log and the three baseline tables, and only those.
- Held-valid documents (both "Yes") are removed before the AI sees them; industry_risk and the review cycle are never selected.
- Cutoff dates are computed by the server from today (Dubai) and issued_within; the AI copies them, never calculates.
- Customer IDs only; ID numbers last 4 characters; no officer notes or screening data.
- Not in the facts → "I don't have that in our data." A server check rejects any answer citing a document code or number not in the facts and replaces it with that sentence.
- Asked if it is a person: it says it is AI.

## Log
- New server-only table ai_activity_log: user, role, question, answer, sources, time. One row per answer, fixed replies included. No browser access.

## Technical details
- Lovable AI via @lovable.dev/ai-gateway, default model openai/gpt-6.1-sol, streamed to completion on the server, strict JSON schema output {answer, sources[]}.
- src/lib/ai-assist.server.ts (facts builder, stop-rule check, validator), src/lib/ai-assist.functions.ts (requireSupabaseAuth + requireStaff), src/components/ghaf/StaffAskAI.tsx, EN/AR copy.
- Tests: stop rules, held-valid exclusion, cutoff date, unknown-fact fallback.
