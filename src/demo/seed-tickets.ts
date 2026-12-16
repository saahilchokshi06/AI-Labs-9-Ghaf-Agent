/**
 * Demo build only: sample tickets with everything that belongs to them (files, upload checks,
 * messages and history), so every staff screen has linked data to show. Tickets are written only
 * for documents the customer really has to send in periodic_review (Doc07 s6). Invented data.
 */
import seedData from "./seed-data.json";
import { addDays, isWorkingDay, uaeDay } from "@/lib/callback-slots";
import { docName } from "@/lib/documents-i18n";
import { issuedCutoff, messageTemplate, type ReasonKey } from "@/lib/resolution";

export type Row = Record<string, unknown>;
type Lang = "en" | "ar";
type Stage = "new" | "in_progress" | "waiting" | "awaiting" | "returned" | "closed";

/** UAE time on the n-th working day before today. */
export function workDayAt(n: number, time: string): string {
  let day = uaeDay(new Date());
  for (let left = n; left > 0;) { day = addDays(day, -1); if (isWorkingDay(day)) left--; }
  return new Date(`${day}T${time}:00+04:00`).toISOString();
}
const dayOf = (iso: string) => uaeDay(new Date(iso));

export const NO_CHECKS = { right_type: false, readable: false, valid_and_current: false, matches_application: false, language: false };
const ALL_CHECKS = { right_type: true, readable: true, valid_and_current: true, matches_application: true, language: true };

interface DocSpec {
  code: string; customer: string; doc: string; stage: Stage; n: number; lang: Lang;
  /** What the automated check said about the customer's answers. */
  outcome?: "passed" | "fix" | "person"; rule?: string;
  /** The officer asked for a new file, for this reason (stage "waiting", or before the final file). */
  asked?: ReasonKey;
  note?: string; alteration?: boolean; type?: string;
}

const FILE_NAMES: Record<string, string> = {
  TL: "Trade license", MOA: "Memorandum and articles", SHR: "Shareholder register", RES: "Board resolution", ADR: "Tenancy contract", BNK: "Bank statements",
  IDO: "Owner passport", IDS: "Signatory Emirates ID", CGS: "Good standing certificate", LIC: "Regulator license", AML: "AML policy", FIN: "Audited accounts",
  FOD: "Offering document", FML: "Fund manager license", SOF: "Source of funds",
};

export interface TicketSeed {
  tickets: Row[]; history: Row[]; uploads: Row[]; checks: Row[]; messages: Row[]; handovers: Row[];
}

export function newTicket(code: string, f: Row): Row {
  return { id: crypto.randomUUID(), ticket_code: code, status: "new", checks: NO_CHECKS, possible_alteration: false, origin: "seed", assigned_to: null, taken_by: null, decided_by: null, decided_at: null,
    merged_into: null, callback_slot: null, callback_language: null, progress_snapshot: null, current_submission_key: null, source_event_key: null, document_code: null, updated_at: f.registered_at, ...f };
}

const ROLE: Record<string, string> = { "SO-01": "service_officer", "CO-01": "compliance_officer", "SCO-01": "senior_compliance_officer", CUSTOMER: "customer", system: "system" };
export function historyRow(tk: Row, action: string, actor: string, from: string | null, to: string, when: string, detail: string, extra: Row = {}): Row {
  return { id: crypto.randomUUID(), ticket_id: tk.id, ticket_code: tk.ticket_code, actor_id: actor, actor_role: ROLE[actor], action, from_status: from, to_status: to, detail, created_at: when,
    customer_message: null, internal_note: null, outcome: null, reason_key: null, source_submission_key: null, ...extra };
}

/** One document ticket and its whole story: file in, officer check, maybe a new file, compliance decision. */
function addDocumentTicket(out: TicketSeed, s: DocSpec, i: number): void {
  const rule = (seedData.document_rules as { document_code: string; document_type: string; valid_rule: string; issued_within: string }[]).find((r) => r.document_code === s.doc)!;
  const mm = String((i * 13) % 50 + 5).padStart(2, "0");
  const hour = (base: number) => `${String(base + (i % 3)).padStart(2, "0")}:${mm}`;
  const redo = s.asked && s.stage !== "waiting";
  const registered = workDayAt(s.n, hour(8 + (i % 4)));
  const tk = newTicket(s.code, { customer_id: s.customer, document_code: s.doc, ticket_type: s.type ?? (s.outcome === "person" ? "person_review" : "document_check"), registered_at: registered, possible_alteration: !!s.alteration });
  out.tickets.push(tk);

  const addFile = (when: string, outcome: string, ruleFailed: string | null, problem: ReasonKey | null, replaces: string | null): { key: string; id: string } => {
    const key = crypto.randomUUID(), id = crypto.randomUUID(), today = dayOf(when);
    const limited = /^\d+ months/.test(rule.issued_within);
    const cutoff = ruleFailed === "issued_within" ? issuedCutoff(rule.issued_within, today) : ruleFailed === "expired" ? today : null;
    const tooOld = issuedCutoff(rule.issued_within, today);
    const issued = problem === "issued_too_long_ago" && tooOld ? addDays(tooOld, -45) : limited ? addDays(today, -20) : addDays(today, -300);
    const expires = /not expired|in force/i.test(rule.valid_rule) ? (problem === "expired" ? addDays(today, -9) : addDays(issued, 365 * (s.doc === "IDO" ? 5 : s.doc === "IDS" ? 2 : 1))) : null;
    out.uploads.push({ id, customer_id: s.customer, document_code: s.doc, slot: 1, file_path: `${s.customer}/${s.doc}/1/${key}.png`, file_name: `${FILE_NAMES[s.doc]}${replaces ? " (new)" : ""}.png`,
      mime_type: "image/png", size_bytes: 240_000 + i * 1311, page_count: 1, submission_key: key, replaces_document_id: replaces, source_upload_id: null, uploaded_at: when,
      // Read only by the demo storage, to draw the sample page for this file.
      demo_sample: { lang: s.lang, issued, expires, blurred: problem === "unreadable" } });
    out.checks.push({ id: crypto.randomUUID(), customer_id: s.customer, document_code: s.doc, outcome, rule_failed: ruleFailed, cutoff_date: cutoff, evaluated_on: today, submission_key: key,
      fingerprint: key, rule_snapshot: { valid_rule: rule.valid_rule, issued_within: rule.issued_within }, response_language: s.lang, created_at: when });
    return { key, id };
  };

  const firstOutcome = s.outcome ?? "passed";
  const first = addFile(registered, redo ? (s.rule ? "fix" : "passed") : firstOutcome, s.rule ?? null, s.asked ?? null, null);
  tk.current_submission_key = first.key;
  const add = (...a: [action: string, actor: string, from: string | null, to: string, when: string, detail: string, extra?: Row]) => {
    out.history.push(historyRow(tk, ...a)); tk.status = a[3]; tk.updated_at = a[4];
  };
  add("register", "system", null, "new", registered, `${s.doc} received; check outcome ${redo && s.rule ? "fix" : redo ? "passed" : firstOutcome}; Doc07 s3, s7`);
  if (s.stage === "new") return;

  let day = s.n;
  add("take", "SO-01", "new", "in_progress", workDayAt(day, hour(12)), "Taken by SO-01; Doc07 s7");
  tk.assigned_to = tk.taken_by = "SO-01";
  if (s.asked) {
    const when = workDayAt(day, hour(14));
    const body = messageTemplate(s.asked, s.lang, { doc: docName(s.doc, rule.document_type, s.lang).toLowerCase(), issuedWithin: rule.issued_within, today: dayOf(when) });
    add("ask_new_file", "SO-01", "in_progress", "waiting_on_customer", when, "Doc07 s7", { outcome: "ask_new_file", reason_key: s.asked, customer_message: body });
    const back = redo ? workDayAt(day - 1, hour(10)) : null;
    out.messages.push({ id: crypto.randomUUID(), ticket_id: tk.id, customer_id: s.customer, document_code: s.doc, reason_key: s.asked, body, lang: s.lang, sent_by: "SO-01", created_at: when, resolved_at: back });
    if (!back) return;
    const second = addFile(back, "passed", null, null, first.id);
    tk.current_submission_key = second.key;
    add("new_file_received", "CUSTOMER", "waiting_on_customer", "in_progress", back, `New file for ${s.doc}; Doc07 s3`);
    day -= 1;
  }
  if (s.stage === "in_progress") return;

  day -= 1;
  const sent = workDayAt(day, hour(9));
  if (s.alteration) add("hand_to_compliance", "SO-01", "in_progress", "awaiting_compliance", sent, "Doc07 s7", { outcome: "hand_to_compliance", internal_note: s.note ?? null });
  else add("pass_to_compliance", "SO-01", "in_progress", "awaiting_compliance", sent, "Doc07 s7", { outcome: "pass_to_compliance", internal_note: s.stage === "awaiting" ? s.note ?? null : null });
  if (!s.alteration) tk.checks = ALL_CHECKS;
  if (s.stage === "awaiting") return;

  day -= 1;
  const decided = workDayAt(day, hour(13));
  if (s.stage === "returned") { add("return_to_officer", "CO-01", "awaiting_compliance", "returned", decided, "Doc07 s7", { outcome: "return_to_officer", internal_note: s.note ?? null }); tk.checks = NO_CHECKS; return; }
  add("accept_document", "CO-01", "awaiting_compliance", "closed", decided, "Doc07 s7", { outcome: "accept_document" });
  Object.assign(tk, { decided_by: "CO-01", decided_at: decided });
}

const OPEN_DOCS: DocSpec[] = [
  { code: "TK-0001", customer: "CU-00435", doc: "ADR", stage: "new", n: 2, lang: "en" },
  { code: "TK-0002", customer: "CU-00438", doc: "IDS", stage: "in_progress", n: 1, lang: "en" },
  { code: "TK-0003", customer: "CU-01441", doc: "ADR", stage: "awaiting", n: 3, lang: "en", note: "All five checks done. The tenancy contract is in force." },
  { code: "TK-0008", customer: "CU-00436", doc: "ADR", stage: "waiting", n: 1, lang: "en", outcome: "fix", rule: "issued_within", asked: "issued_too_long_ago" },
  { code: "TK-0009", customer: "CU-00462", doc: "CGS", stage: "returned", n: 5, lang: "en", note: "Please confirm that the name on the certificate is the legal name in the profile." },
  { code: "TK-0010", customer: "CU-00447", doc: "SHR", stage: "new", n: 1, lang: "ar", outcome: "person", rule: "not_sure" },
  { code: "TK-0011", customer: "CU-01432", doc: "SOF", stage: "awaiting", n: 4, lang: "ar", alteration: true, note: "Two fonts on page 1. Please compare it with the original." },
  { code: "TK-0012", customer: "CU-00865", doc: "MOA", stage: "new", n: 3, lang: "en", outcome: "fix", rule: "translation" },
  { code: "TK-0013", customer: "CU-00443", doc: "SHR", stage: "awaiting", n: 2, lang: "ar", note: "Every owner of 25% or more is shown." },
  { code: "TK-0014", customer: "CU-00440", doc: "ADR", stage: "in_progress", n: 3, lang: "en", rule: "issued_within", asked: "issued_too_long_ago" },
];

/** Decided in the last four weeks. n is filled in below, oldest first. */
const CLOSED: ({ kind: "doc" } & Omit<DocSpec, "code" | "stage" | "n"> | { kind: "exception"; customer: string; allow: boolean; note: string } | { kind: "risk"; customer: string; note: string } | { kind: "call"; customer: string; by: string; lang: Lang; question: string | null })[] = [
  { kind: "doc", customer: "CU-00874", doc: "LIC", lang: "en", rule: "expired", asked: "expired" },
  { kind: "risk", customer: "CU-00874", note: "Licensed by the Central Bank of the UAE. Review the file again in 12 months." },
  { kind: "call", customer: "CU-00435", by: "SO-01", lang: "en", question: "Which utility bill can I send?" },
  { kind: "doc", customer: "CU-00874", doc: "AML", lang: "en" },
  { kind: "doc", customer: "CU-00443", doc: "TL", lang: "ar", rule: "expired", asked: "expired" },
  { kind: "exception", customer: "CU-00438", allow: true, note: "The tenancy contract is with the landlord for renewal. Ten more working days." },
  { kind: "doc", customer: "CU-00447", doc: "RES", lang: "ar" },
  { kind: "doc", customer: "CU-01432", doc: "TL", lang: "ar" },
  { kind: "call", customer: "CU-00447", by: "SO-01", lang: "ar", question: null },
  { kind: "risk", customer: "CU-01432", note: "Used vehicle dealer. Source of funds is on file and explained." },
  { kind: "doc", customer: "CU-00462", doc: "RES", lang: "en", asked: "pages_missing" },
  { kind: "doc", customer: "CU-00865", doc: "SHR", lang: "en" },
  { kind: "exception", customer: "CU-00447", allow: false, note: "The passport has expired. An expired ID cannot be used (Doc07 s3)." },
  { kind: "doc", customer: "CU-00438", doc: "SHR", lang: "en", rule: "issued_within", asked: "issued_too_long_ago" },
  { kind: "call", customer: "CU-00462", by: "CO-01", lang: "en", question: "Do you need a certified translation for a UK certificate?" },
  { kind: "doc", customer: "CU-00447", doc: "ADR", lang: "ar", rule: "issued_within", asked: "issued_too_long_ago" },
  { kind: "doc", customer: "CU-00440", doc: "RES", lang: "en" },
  { kind: "risk", customer: "CU-00865", note: "Gold dealer. Main suppliers named in the source of funds statement." },
  { kind: "doc", customer: "CU-00865", doc: "ADR", lang: "en", asked: "unreadable" },
  { kind: "exception", customer: "CU-00462", allow: true, note: "The UK register is slow in December. Five more working days." },
  { kind: "doc", customer: "CU-01432", doc: "ADR", lang: "ar" },
  { kind: "call", customer: "CU-00865", by: "SO-01", lang: "en", question: "Who signs the source of funds statement?" },
  { kind: "doc", customer: "CU-00447", doc: "IDO", lang: "ar", asked: "unreadable" },
  { kind: "doc", customer: "CU-00438", doc: "ADR", lang: "en" },
  { kind: "exception", customer: "CU-00435", allow: true, note: "Office move this month. Five more working days for the new contract." },
  { kind: "doc", customer: "CU-00865", doc: "IDS", lang: "en" },
  { kind: "call", customer: "CU-00438", by: "SO-01", lang: "en", question: null },
  { kind: "doc", customer: "CU-00462", doc: "ADR", lang: "en" },
  { kind: "doc", customer: "CU-00865", doc: "SOF", lang: "en" },
  { kind: "exception", customer: "CU-00443", allow: false, note: "The new shareholder register was sent the same day, so no more time is needed." },
  { kind: "call", customer: "CU-00443", by: "SCO-01", lang: "ar", question: null },
];

function handover(customer: string, when: string): { key: string; row: Row } {
  const key = crypto.randomUUID();
  return { key, row: { id: crypto.randomUUID(), customer_id: customer, document_code: null, user_words: "Can I have more time?", app_checked: "Doc07 s7; no document check performed", app_told_user: "A person will review it.",
    event_key: key, event_source: "chat", is_exception: true, created_at: when } };
}

/** An exception request from Nabat (Doc07 s7: a senior compliance officer decides). */
export function addException(out: TicketSeed, code: string, customer: string, when: string, decision?: { allow: boolean; note: string; at: string }): void {
  const h = handover(customer, when);
  out.handovers.push(h.row);
  const tk = newTicket(code, { customer_id: customer, ticket_type: "exception", registered_at: when, source_event_key: `handover:${h.key}` });
  out.tickets.push(tk);
  out.history.push(historyRow(tk, "register", "system", null, "new", when, "The customer asked for more time in Nabat; Doc07 s7"));
  if (!decision) return;
  const action = decision.allow ? "allow_exception" : "deny_exception";
  Object.assign(tk, { status: "closed", assigned_to: "SCO-01", decided_by: "SCO-01", decided_at: decision.at, updated_at: decision.at });
  out.history.push(historyRow(tk, action, "SCO-01", "new", "closed", decision.at, "Doc07 s7", { outcome: action, internal_note: decision.note }));
}

/** A higher-risk customer: a senior compliance officer decides (Doc07 s2.3, s7). */
export function addRiskReview(out: TicketSeed, code: string, customer: string, when: string, decision?: { note: string; at: string }): void {
  const tk = newTicket(code, { customer_id: customer, ticket_type: "person_review", status: "awaiting_senior", registered_at: when, source_event_key: `eligibility:${customer}` });
  out.tickets.push(tk);
  out.history.push(historyRow(tk, "register", "system", null, "awaiting_senior", when, "Doc07 s2.3: higher-risk industry; a senior compliance officer approves"));
  if (!decision) return;
  Object.assign(tk, { status: "closed", assigned_to: "SCO-01", decided_by: "SCO-01", decided_at: decision.at, updated_at: decision.at });
  out.history.push(historyRow(tk, "allow_exception", "SCO-01", "awaiting_senior", "closed", decision.at, "Doc07 s7", { outcome: "allow_exception", internal_note: decision.note }));
}

export function buildTicketSeed(): TicketSeed {
  const out: TicketSeed = { tickets: [], history: [], uploads: [], checks: [], messages: [], handovers: [] };
  OPEN_DOCS.forEach((s, i) => addDocumentTicket(out, s, i));
  addException(out, "TK-0004", "CU-00435", workDayAt(1, "15:20"));
  addRiskReview(out, "TK-0005", "CU-01441", workDayAt(4, "10:05"));
  CLOSED.forEach((c, i) => {
    const code = `TK-${String(101 + i).padStart(4, "0")}`;
    const n = 20 - Math.floor((i * 16) / (CLOSED.length - 1)); // 20 down to 4 working days ago
    if (c.kind === "doc") addDocumentTicket(out, { ...c, code, stage: "closed", n }, i);
    else if (c.kind === "exception") addException(out, code, c.customer, workDayAt(n, `${10 + (i % 6)}:25`), { allow: c.allow, note: c.note, at: workDayAt(n - 1, "11:40") });
    else if (c.kind === "risk") addRiskReview(out, code, c.customer, workDayAt(n, "09:50"), { note: c.note, at: workDayAt(n - 2, "14:15") });
    else {
      const slot = workDayAt(n - 1, "11:00"), booked = workDayAt(n, "16:10"), done = workDayAt(n - 1, "11:25");
      const tk = newTicket(code, { customer_id: c.customer, ticket_type: "callback", status: "closed", registered_at: booked, updated_at: done, assigned_to: c.by, taken_by: c.by, decided_by: c.by, decided_at: done,
        callback_slot: slot, callback_language: c.lang, source_event_key: `callback:${code}` });
      out.tickets.push(tk);
      out.history.push(
        historyRow(tk, "callback_booked", "CUSTOMER", null, "new", booked, `Booked in Nabat${c.question ? ` · Question: ${c.question}` : ""}`),
        historyRow(tk, "callback_confirmed", c.by, "new", "in_progress", workDayAt(n, "16:45"), `Confirmed by ${c.by}; Doc07 s7`),
        historyRow(tk, "callback_done", c.by, "in_progress", "closed", done, `Call done by ${c.by}; Doc07 s7`),
      );
    }
  });
  return out;
}
