# Document setup presentation
- Setup tabs and filters use the Staff route search state. Why: navigation preserves choices without changing the existing ticket views.
- Customer request badges derive from server-owned request state, and notices pass through getReply. Why: reloads preserve New/Pending/sent transitions and chat stays consistent with the checklist.

# Linked business presentation
- The active business is validated route search state; CustomerPage is keyed by business and every customer query/link keeps that ID. Why: chat, vault and stale responses cannot leak across switches.
- Business cards and customer progress use document slots and isSentBusinessSlot; nicknames are labels per login, never legal-name edits. Why: identical names remain distinct and counts agree across screens.
- Shared results retain a snapshot of selected targets; automatic copies reuse only complete file answers and keep retry keys. Why: successful copies stay visible while missing company questions and failed copies remain actionable.

# Staff Insights
- Insights filters live in Staff route search and every chart exports its displayed aggregate rows. Why: reloads and CSVs preserve the same view.
