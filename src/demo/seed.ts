/**
 * Demo build only: the starting data for the preview. Rules, eligibility lists and review rows
 * come from the course CSVs (seed-data.json, built by scripts/build-demo-seed.py). Business
 * names, profiles, tickets and messages below are invented sample data.
 */
import seedData from "./seed-data.json";
import { accountEmail } from "@/lib/accounts";
import { addDays, isWorkingDay, slotAt, uaeDay } from "@/lib/callback-slots";

type Row = Record<string, unknown>;

const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();
/** The n-th UAE working day after today, for seeded calls. */
const nextWorkDay = (n: number) => { let d = uaeDay(new Date()); let left = n; while (left > 0) { d = addDays(d, 1); if (isWorkingDay(d)) left--; } return d; };

const ACCOUNTS: { id: string; role: string }[] = [
  { id: "CU-00436", role: "customer" }, { id: "CU-00435", role: "customer" }, { id: "CU-00442", role: "customer" },
  { id: "CU-01441", role: "customer" }, { id: "CU-09001", role: "customer" },
  { id: "SO-01", role: "service_officer" }, { id: "CO-01", role: "compliance_officer" }, { id: "SCO-01", role: "senior_compliance_officer" },
];
/** Fixed user IDs, so a reset gives the same accounts. */
const UID: Record<string, string> = Object.fromEntries(ACCOUNTS.map((a, i) => [a.id, `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`]));

const BUSINESSES: Record<string, { name: string; contact: string; legal: string; type: string; year: number; band: string; owners: number; operators: number; bank: boolean; licence?: boolean }> = {
  "CU-00436": { name: "Oasis Palm Commerce", contact: "Omar Rahman", legal: "Oasis Palm Commerce LLC", type: "Technology or online commerce company", year: 2019, band: "10-49", owners: 1, operators: 1, bank: false },
  "CU-00435": { name: "Saffron Lane Consulting", contact: "Mariam Haddad", legal: "Saffron Lane Consulting LLC", type: "Trading or services company", year: 2017, band: "1-9", owners: 1, operators: 1, bank: false },
  "CU-00442": { name: "Bright Minds Learning Centre", contact: "Layla Nasser", legal: "Bright Minds Learning Centre LLC", type: "Other", year: 2015, band: "50-249", owners: 1, operators: 1, bank: false },
  "CU-01441": { name: "Falcon Crest Capital Fund", contact: "Yusuf Karim", legal: "Falcon Crest Capital Fund LP", type: "Investment fund or asset manager", year: 2021, band: "10-49", owners: 1, operators: 1, bank: false, licence: true },
};

function profile(id: string): Row {
  const b = BUSINESSES[id];
  const slug = b.name.toLowerCase().replace(/[^a-z]+/g, "");
  return {
    customer_id: id, full_name: b.contact, position: "Managing director", work_email: `${b.contact.split(" ")[0].toLowerCase()}@${slug}.example`, preferred_language: "en", mobile: null,
    legal_name: b.legal, trading_name: b.name, trade_licence_number: `TL-${id.slice(3)}-2019`, country_incorporated: "AE", business_type: b.type, year_established: b.year,
    employees_band: b.band, owned_outside_uae: false, owner_countries: [],
    holds_financial_licence: !!b.licence, regulator: b.licence ? "Securities and Commodities Authority" : null, licence_types: b.licence ? ["asset_management"] : [],
    licence_number: b.licence ? `SCA-${id.slice(3)}-77` : null, sectors: ["none"], sanctioned_links: ["none"],
    holds_bank_account: b.bank, owners_25pct: b.owners, account_operators: b.operators,
    sections_saved: ["A", "B", "C", "D", "E"], completed_at: ago(30), confirmed_at: ago(30), checklist_snapshot: null, updated_at: ago(30),
  };
}

const NO_CHECKS = { right_type: false, readable: false, valid_and_current: false, matches_application: false, language: false };
function ticket(code: string, f: Row): Row {
  return { id: crypto.randomUUID(), ticket_code: code, checks: NO_CHECKS, possible_alteration: false, origin: "seed", assigned_to: null, taken_by: null, decided_by: null, decided_at: null,
    merged_into: null, callback_slot: null, callback_language: null, progress_snapshot: null, current_submission_key: null, source_event_key: null, document_code: null, ...f, updated_at: f.registered_at };
}

const FIX_GUIDES: [string, string, string, string, string][] = [
  ["unreadable", "Make every word readable", "Send a clear scan or photo in good light. Every word and number must be easy to read.", "اجعل كل كلمة واضحة", "أرسل نسخة واضحة بإضاءة جيدة. يجب أن تكون كل كلمة وكل رقم واضحًا."],
  ["pages_missing", "Send every page", "Send all pages of the document, each page in full, with no edges cut off.", "أرسل كل الصفحات", "أرسل كل صفحات المستند كاملة، دون قص أي جزء."],
  ["issued_too_long_ago", "Send a newer copy", "This document must be recent. Send one issued within the time the rule allows.", "أرسل نسخة أحدث", "يجب أن يكون هذا المستند حديثًا. أرسل نسخة صادرة خلال المدة المسموح بها."],
  ["expired", "Send a document that is still valid", "This document has expired or expires too soon. Send the renewed one.", "أرسل مستندًا ساري المفعول", "انتهت صلاحية هذا المستند أو تنتهي قريبًا. أرسل النسخة المجددة."],
  ["wrong_document", "Send the right document", "This is not the document we asked for. Check the name of the document and send that one.", "أرسل المستند الصحيح", "هذا ليس المستند المطلوب. تحقق من اسم المستند وأرسله."],
  ["name_differs", "Check the business name", "The business name must match the legal name in your application. If you trade under another name, tell us.", "تحقق من اسم الشركة", "يجب أن يطابق اسم الشركة الاسم القانوني في طلبك. إذا كنت تعمل باسم تجاري آخر، أخبرنا."],
  ["language", "Send Arabic or English", "Send the document in Arabic or English, or with a certified translation.", "أرسل بالعربية أو الإنجليزية", "أرسل المستند بالعربية أو الإنجليزية، أو مع ترجمة معتمدة."],
  ["other", "A person will explain", "A service officer will tell you what to send.", "سيشرح لك أحد الموظفين", "سيخبرك موظف الخدمة بما يجب إرساله."],
];

export function buildSeed(): Record<string, Row[]> {
  const data = seedData as Record<string, Row[]>;
  const reviewIds = Object.keys(BUSINESSES);
  const t = [
    ticket("TK-0001", { customer_id: "CU-00435", document_code: "ADR", ticket_type: "document_check", status: "new", registered_at: ago(2, 3) }),
    ticket("TK-0002", { customer_id: "CU-00442", document_code: "IDS", ticket_type: "document_check", status: "in_progress", assigned_to: "SO-01", taken_by: "SO-01",
      checks: { ...NO_CHECKS, right_type: true, readable: true }, registered_at: ago(1, 5) }),
    ticket("TK-0003", { customer_id: "CU-01441", document_code: "SOF", ticket_type: "document_check", status: "awaiting_compliance", assigned_to: "SO-01", taken_by: "SO-01",
      checks: { right_type: true, readable: true, valid_and_current: true, matches_application: true, language: true }, registered_at: ago(3, 2) }),
    ticket("TK-0004", { customer_id: "CU-00435", ticket_type: "exception", status: "new", registered_at: ago(1, 1), source_event_key: "seed:exception" }),
    ticket("TK-0005", { customer_id: "CU-01441", ticket_type: "person_review", status: "awaiting_senior", registered_at: ago(5), source_event_key: "eligibility:CU-01441" }),
    ticket("TK-0006", { customer_id: "CU-00442", ticket_type: "callback", status: "new", registered_at: ago(0, 4), callback_slot: slotAt(nextWorkDay(1), "10:00"), callback_language: "en", progress_snapshot: "3/5 sent, 2 held", source_event_key: "callback:seed" }),
    ticket("TK-0007", { customer_id: "CU-01441", ticket_type: "callback", status: "in_progress", assigned_to: "CO-01", taken_by: "CO-01", registered_at: ago(1, 2), callback_slot: slotAt(nextWorkDay(1), "11:30"), callback_language: "ar", progress_snapshot: "1/4 sent, 3 held", source_event_key: "callback:seed2" }),
  ];
  // Closed history for Insights: four weeks of tickets, spread over weekdays and working hours (fixed pattern, no randomness).
  const docs = ["TL", "MOA", "ADR", "IDS", "BNK", "SOF", "SHR"];
  const types = ["document_check", "document_check", "document_check", "person_review", "callback", "exception"];
  for (let i = 0; i < 36; i++) {
    const type = types[i % types.length];
    const decider = type === "exception" ? "SCO-01" : i % 3 === 0 ? "SO-01" : "CO-01";
    const days = 2 + ((i * 7) % 26);
    const hour = [0, 2, 4, 6, 9, 13, 17][i % 7];
    t.push(ticket(`TK-${String(101 + i).padStart(4, "0")}`, {
      customer_id: reviewIds[i % reviewIds.length], document_code: type === "document_check" ? docs[i % docs.length] : null, ticket_type: type,
      status: "closed", assigned_to: decider, taken_by: type === "document_check" ? "SO-01" : null, decided_by: decider,
      decided_at: ago(Math.max(0, days - 1 - (i % 3))), registered_at: ago(days, hour),
      checks: { right_type: true, readable: true, valid_and_current: true, matches_application: true, language: true },
    }));
  }
  const h = (tk: Row, action: string, actor: string, role: string, from: string | null, to: string, detail: string, when: string): Row => ({
    id: crypto.randomUUID(), ticket_id: tk.id, ticket_code: tk.ticket_code, actor_id: actor, actor_role: role, action, from_status: from, to_status: to, detail, created_at: when,
    customer_message: null, internal_note: null, outcome: null, reason_key: null, source_submission_key: null });
  return {
    ...data,
    auth_users: ACCOUNTS.map((a) => ({ id: UID[a.id], email: accountEmail(a.id) })),
    account_links: ACCOUNTS.map((a) => ({ user_id: UID[a.id], account_id: a.id, ui_language: null, created_at: ago(60) })),
    user_roles: ACCOUNTS.map((a) => ({ id: crypto.randomUUID(), user_id: UID[a.id], role: a.role })),
    business_profiles: [
      ...ACCOUNTS.filter((a) => a.role === "customer").map((a) => ({ user_id: UID[a.id], customer_id: a.id, nickname: null, added_at: ago(60) })),
      { user_id: UID["CU-00436"], customer_id: "CU-00435", nickname: "Consulting arm", added_at: ago(40) },
    ],
    customer_profiles: reviewIds.map(profile),
    customer_reviews: reviewIds.map((id) => ({ customer_id: id, status: "open", completed_at: null, closed_at: null, closed_by: null, updated_at: ago(10) })),
    demo_customers: reviewIds.map((id) => ({ customer_id: id, business_name: BUSINESSES[id].name, contact_name: BUSINESSES[id].contact, is_sample: true })),
    demo_review_dates: reviewIds.map((id) => ({ customer_id: id, opened_offset_days: -10, due_offset_days: 20 })),
    fix_guides: FIX_GUIDES.map(([reason_key, title_en, body_en, title_ar, body_ar]) => ({ reason_key, title_en, body_en, title_ar, body_ar, source: "Doc07 s3" })),
    tickets: t,
    ticket_history: [
      h(t[0], "register", "system", "system", null, "new", "ADR received; Doc07 s3", ago(2, 3)),
      h(t[1], "take", "SO-01", "service_officer", "new", "in_progress", "Taken by SO-01; Doc07 s7", ago(1, 2)),
      h(t[2], "send_for_approval", "SO-01", "service_officer", "in_progress", "awaiting_compliance", "Sent for compliance approval; Doc07 s7", ago(2)),
      h(t[4], "register", "system", "system", null, "awaiting_senior", "Doc07 s2.3: higher-risk industry; a senior compliance officer approves", ago(5)),
      h(t[5], "callback_booked", "CUSTOMER", "customer", null, "new", "Booked in Nabat · 3/5 sent, 2 held · Question: Which address proof can I send for a free-zone office?", ago(0, 4)),
      h(t[6], "callback_booked", "CUSTOMER", "customer", null, "new", "Booked in Nabat · 1/4 sent, 3 held", ago(1, 2)),
      h(t[6], "callback_confirmed", "CO-01", "compliance_officer", "new", "in_progress", "Confirmed by CO-01; Doc07 s7", ago(1, 1)),
    ],
    ticket_messages: [],
    reminder_log: [{ id: crypto.randomUUID(), customer_id: "CU-00435", document_code: "ADR", kind: "reminder", channel: "email", sent_at: ago(3) }],
    reminder_preferences: [],
    activity_log: [
      { id: crypto.randomUUID(), created_at: ago(1, 2), user_id: UID["SO-01"], user_email: accountEmail("SO-01"), role: "service_officer", action: "take", inputs: { button: "take" }, result_summary: "new → in_progress", ticket_code: "TK-0002", customer_id: "CU-00442" },
      { id: crypto.randomUUID(), created_at: ago(2), user_id: UID["SO-01"], user_email: accountEmail("SO-01"), role: "service_officer", action: "send_for_approval", inputs: { button: "send_for_approval" }, result_summary: "in_progress → awaiting_compliance · 5/5 checks ticked", ticket_code: "TK-0003", customer_id: "CU-01441" },
    ],
  };
}
