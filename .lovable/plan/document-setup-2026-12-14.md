# Public Home page

## What changes for people
- Anyone not signed in who opens the app lands on a new public Home page that follows your screenshot, with the Ghaf Bank name, logo and green and cream colours.
- Signed-in customers who open the Home page go straight to their review. Signed-in staff go to the Staff desk.
- The customer review moves from the Home address to its own address, "/review". Old links to the Home address still bring customers to their review.
- There's a new public Required documents page.

## Home page layout
1. Top bar: logo, a small grey "Interactive prototype" label, the English/Arabic switch, the Larger text button and "Log in". Under it are three tabs: Home, Open an account, Help and support.
2. Left side of the top section: "A better way to bank", "Your bank. Your next step." on two lines, "Open an account →" (opens Create an account), "Check required documents →", and three ticks.
3. Globe picture with the currency pills, labelled "A world of banking". It has no source line and states no facts about currencies.
4. Sign-in card on the right: Customer and Staff tabs, empty User ID and Password fields, and "Log in →". The "Forgot your user ID or password?" link shows "Not available in this prototype". Below the card are the grey prototype note and "New customer? Create an account".
5. "How can we help you today?" with three cards: Prepare your documents (opens Required documents), Track your review (opens sign-in) and Talk to Ghaf Bank assistant (opens the chat). "Explore support →" links to Help and support.
6. Footer with the fictional company line and "Prototype only · No live data."
7. Chat bubble: "Hi, I'm the Ghaf Bank assistant."

## Assistant on Home (fixed replies, no AI)
- Its first message is always "I am an AI assistant, and you can ask for a person."
- When asked what to send, it lists the required documents by business type (Doc07 s3).
- Requests for a person, complaints, exceptions or more time get "A person will review it."
- Questions about a review get a prompt to log in.
- Anything else gets "That isn't in our files." plus a person option.
- It never promises an outcome or a time.

## Required documents page
- The list comes from the document rules table: every business needs TL, MOA, SHR, RES, ADR, IDO and IDS, plus BNK if it holds a bank account. Extra groups: outside the UAE (CGS), licensed financial firm (LIC, AML, FIN), investment fund (FIN, FOD, FML) and higher-risk industry (SOF).
- Each row shows the document name and its rule (valid rule, issued within). The source shown is Doc07 s3.
- It uses no customer data.

## Rules kept
- It never says accepted, approved, rejected or refused, and never promises an outcome or a time.
- Every text has an Arabic version, the layout switches to right to left, and digits are Western.
- On phones and at 200% zoom, the sign-in card moves under the top section and the cards stack, with no overlap and no text cut off with "…".

## Technical details
- New `src/routes/index.tsx` (public). Its beforeLoad sends a signed-in user to /review or /staff based on getMyAccount. The customer index moves to `_customer/review.tsx`, and every Link or redirect to "/" for customers is updated.
- New `src/routes/documents.tsx`. A public server function reads only the code, name, valid_rule, issued_within and group columns of document_rules through the server client, so the browser still gets no grants on the table.
- The sign-in card reuses the existing login logic from login.tsx (shared component), and /login stays.
- Public chat replies come from a new branch in getReply (src/lib/chat.ts) that has no customer context.
- All text lives in src/lib/i18n.ts in English and Arabic. The globe is an inline SVG using design tokens.
- Tests cover the public reply rules and the required documents grouping. Browser checks run at 1280 and 375 in English and Arabic, signed out, and as a customer and staff to confirm the redirects.
