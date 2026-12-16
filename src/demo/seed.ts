/**
 * Demo build only: the starting data for the preview. Rules, eligibility lists and review rows
 * come from the course CSVs (seed-data.json, built by scripts/build-demo-seed.py). Business
 * names, profiles, tickets and messages below are invented sample data.
 */
import seedData from "./seed-data.json";
import { accountEmail } from "@/lib/accounts";
import { ticketActivityAction } from "@/lib/activity";
import { addDays, isWorkingDay, slotAt, uaeDay } from "@/lib/callback-slots";
import { addWorkingHours, workingHoursBetween } from "@/lib/working-hours";
import { buildTicketSeed, historyRow, newTicket, type Row } from "./seed-tickets";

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

interface Business { name: string; contact: string; position: string; email: string; licenceNo: string; type: string; year: number; band: string; lang?: "en" | "ar"; country?: string; regulator?: string; sectors?: string[] }
/** The four that can sign in use the same names as the live app (demo_customers, customer_profiles). The rest are invented. */
const BUSINESSES: Record<string, Business> = {
  "CU-00436": { name: "Oasis Palm Foods LLC", contact: "Tariq Al Nuaimi", position: "Owner", email: "tariq@oasispalm.example", licenceNo: "DED-410367", type: "Technology or online commerce company", year: 2019, band: "1-9" },
  "CU-00435": { name: "Desert Cedar Logistics LLC", contact: "Omar Al Suwaidi", position: "Managing director", email: "omar@desertcedar.example", licenceNo: "DED-639271", type: "Trading or services company", year: 2016, band: "10-49" },
  "CU-00442": { name: "Al Noor Trading LLC", contact: "Fatima Al Mansoori", position: "Managing director", email: "fatima@alnoor-trading.example", licenceNo: "DED-784512", type: "Other", year: 2014, band: "10-49" },
  "CU-01441": { name: "Gulf Horizon Engineering LLC", contact: "Layla Al Hashemi", position: "Chief executive", email: "layla@gulfhorizon.example", licenceNo: "ADGM-552908", type: "Investment fund or asset manager", year: 2012, band: "50-249" },
  "CU-00438": { name: "Blue Dune Apps LLC", contact: "Salma Idris", position: "Founder", email: "salma@bluedune.example", licenceNo: "DED-512044", type: "Technology or online commerce company", year: 2020, band: "1-9" },
  "CU-00440": { name: "Pearl Cart Online LLC", contact: "Daniel Reyes", position: "Managing director", email: "daniel@pearlcart.example", licenceNo: "DED-377120", type: "Technology or online commerce company", year: 2018, band: "10-49" },
  "CU-00443": { name: "Marsa Coast Trading LLC", contact: "Khalid Al Zaabi", position: "Owner", email: "khalid@marsacoast.example", licenceNo: "DED-290518", type: "Trading or services company", year: 2011, band: "10-49", lang: "ar" },
  "CU-00447": { name: "Dar Al Waha Supplies LLC", contact: "Huda Al Ali", position: "General manager", email: "huda@daralwaha.example", licenceNo: "DED-618835", type: "Trading or services company", year: 2015, band: "10-49", lang: "ar" },
  "CU-00462": { name: "Northgate Studio Ltd", contact: "Helen Carter", position: "Director", email: "helen@northgate.example", licenceNo: "UK-09471626", type: "Other", year: 2016, band: "1-9", country: "GB" },
  "CU-00865": { name: "Amber Souk Jewellers LLC", contact: "Rashid Karimi", position: "Owner", email: "rashid@ambersouk.example", licenceNo: "DED-733409", type: "Trading or services company", year: 2009, band: "10-49", sectors: ["gold"] },
  "CU-00874": { name: "Dune Pay Services LLC", contact: "Priya Menon", position: "Chief executive", email: "priya@dunepay.example", licenceNo: "DIFC-204417", type: "Licensed payment or financial firm", year: 2021, band: "10-49", regulator: "Central Bank of the UAE" },
  "CU-01432": { name: "Sahra Motors LLC", contact: "Hamad Al Ketbi", position: "Managing director", email: "hamad@sahramotors.example", licenceNo: "DED-156092", type: "Trading or services company", year: 2013, band: "10-49", lang: "ar", sectors: ["used_vehicles"] },
};

function profile(id: string): Row {
  const b = BUSINESSES[id];
  return {
    customer_id: id, full_name: b.contact, position: b.position, work_email: b.email, preferred_language: b.lang ?? "en", mobile: null,
    legal_name: b.name, trading_name: null, trade_licence_number: b.licenceNo, country_incorporated: b.country ?? "AE", business_type: b.type, year_established: b.year,
    employees_band: b.band, owned_outside_uae: false, owner_countries: [],
    holds_financial_licence: !!b.regulator, regulator: b.regulator ?? null, licence_types: b.regulator ? ["payment_services"] : [],
    licence_number: b.regulator ? `LIC-${id.slice(3)}-77` : null, sectors: b.sectors ?? ["none"], sanctioned_links: ["none"],
    holds_bank_account: false, owners_25pct: 1, account_operators: 1,
    sections_saved: ["A", "B", "C", "D", "E"], completed_at: ago(40), confirmed_at: ago(40), checklist_snapshot: null, updated_at: ago(40),
  };
}

/** When a customer finished sending, so that this many working hours of the 72 are left (Doc07 s4). */
function finishedWithHoursLeft(hours: number): string {
  const now = new Date();
  for (let h = 1; h < 24 * 10; h++) {
    const start = new Date(now.getTime() - h * 3600000);
    if (workingHoursBetween(now, addWorkingHours(start, 72)) <= hours) return start.toISOString();
  }
  return ago(3);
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

/**
 * The course review data is from 2025. The app shows review dates relative to today, so the dates of
 * held documents move by the same number of days; otherwise a "held and valid" document looks expired.
 */
const DUE_IN_DAYS = 20;
function shiftHeldDates(r: Row): Row {
  const due = String(r.review_due_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return r;
  const days = Math.round((Date.parse(addDays(uaeDay(new Date()), DUE_IN_DAYS)) - Date.parse(due)) / 86400000);
  const move = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? addDays(v, days) : v);
  return { ...r, held_expiry_date: move(r.held_expiry_date), held_issue_date: move(r.held_issue_date), held_document_received_date: move(r.held_document_received_date) };
}

export function buildSeed(): Record<string, Row[]> {
  const data = seedData as Record<string, Row[]>;
  const reviewIds = Object.keys(BUSINESSES);
  const seed = buildTicketSeed();
  const callA = newTicket("TK-0006", { customer_id: "CU-00442", ticket_type: "callback", registered_at: ago(0, 4), callback_slot: slotAt(nextWorkDay(1), "10:00"), callback_language: "en", progress_snapshot: "0/0 sent, 7 held", source_event_key: "callback:seed" });
  const callB = newTicket("TK-0007", { customer_id: "CU-01441", ticket_type: "callback", status: "in_progress", assigned_to: "CO-01", taken_by: "CO-01", registered_at: ago(1, 2), callback_slot: slotAt(nextWorkDay(1), "11:30"), callback_language: "ar", progress_snapshot: "1/1 sent, 10 held", source_event_key: "callback:seed2" });
  const tickets = [...seed.tickets, callA, callB];
  const history = [
    ...seed.history,
    historyRow(callA, "callback_booked", "CUSTOMER", null, "new", ago(0, 4), "Booked in Nabat · 0/0 sent, 7 held · Question: When will my review be finished?"),
    historyRow(callB, "callback_booked", "CUSTOMER", null, "new", ago(1, 2), "Booked in Nabat · 1/1 sent, 10 held"),
    historyRow(callB, "callback_confirmed", "CO-01", "new", "in_progress", ago(1, 1), "Confirmed by CO-01; Doc07 s7"),
  ];
  // What staff did on those tickets, for the Activity log.
  const customerOf = new Map(tickets.map((tk) => [tk.ticket_code, tk.customer_id]));
  const activity = history.flatMap((h): Row[] => {
    const actor = String(h.actor_id);
    const action = h.action === "callback_confirmed" ? "confirm_call" : h.action === "callback_done" ? "log_call" : ticketActivityAction(String(h.action));
    if (!action || !UID[actor] || actor.startsWith("CU-")) return [];
    return [{ id: crypto.randomUUID(), created_at: h.created_at, user_id: UID[actor], user_email: accountEmail(actor), role: h.actor_role, action, inputs: { button: h.action },
      result_summary: `${h.from_status} → ${h.to_status}`, ticket_code: h.ticket_code, customer_id: customerOf.get(h.ticket_code) ?? null }];
  });
  /** Everything is sent for these three: two wait for Ghaf inside the 72 working hours, one review is finished. */
  const finished: Record<string, Row> = {
    "CU-00443": { completed_at: finishedWithHoursLeft(14) },
    "CU-00440": { completed_at: finishedWithHoursLeft(40) },
    "CU-00874": { status: "closed", completed_at: ago(16), closed_at: ago(12), closed_by: "CO-01", updated_at: ago(12) },
  };
  const reviewRows = (data.periodic_review ?? []).map(shiftHeldDates);
  const isHeld = (r: Row) => r.ghaf_holds_document === "Yes" && r.held_still_valid_and_current_at_review === "Yes";
  return {
    ...data,
    periodic_review: reviewRows,
    auth_users: ACCOUNTS.map((a) => ({ id: UID[a.id], email: accountEmail(a.id) })),
    account_links: ACCOUNTS.map((a) => ({ user_id: UID[a.id], account_id: a.id, ui_language: null, created_at: ago(60) })),
    user_roles: ACCOUNTS.map((a) => ({ id: crypto.randomUUID(), user_id: UID[a.id], role: a.role })),
    business_profiles: [
      ...ACCOUNTS.filter((a) => a.role === "customer").map((a) => ({ user_id: UID[a.id], customer_id: a.id, nickname: null, added_at: ago(60) })),
      { user_id: UID["CU-00436"], customer_id: "CU-00435", nickname: "Logistics arm", added_at: ago(40) },
    ],
    customer_profiles: reviewIds.map(profile),
    customer_reviews: reviewIds.map((id) => ({ customer_id: id, status: "open", completed_at: null, closed_at: null, closed_by: null, updated_at: ago(10), ...finished[id] })),
    demo_customers: reviewIds.map((id) => ({ customer_id: id, business_name: BUSINESSES[id].name, contact_name: BUSINESSES[id].contact, is_sample: true })),
    demo_review_dates: reviewIds.map((id) => ({ customer_id: id, opened_offset_days: -30, due_offset_days: DUE_IN_DAYS })),
    fix_guides: FIX_GUIDES.map(([reason_key, title_en, body_en, title_ar, body_ar]) => ({ reason_key, title_en, body_en, title_ar, body_ar, source: "Doc07 s3" })),
    tickets,
    ticket_history: history,
    ticket_messages: seed.messages,
    document_uploads: seed.uploads,
    document_check_log: seed.checks,
    handover_log: seed.handovers,
    review_log: reviewIds.map((id) => {
      const rows = reviewRows.filter((r) => r.customer_id === id);
      return { id: crypto.randomUUID(), customer_id: id, reused_codes: rows.filter(isHeld).map((r) => r.document_code), asked_codes: rows.filter((r) => !isHeld(r)).map((r) => r.document_code), created_at: ago(30) };
    }),
    reminder_log: [
      { id: crypto.randomUUID(), customer_id: "CU-00435", document_code: "ADR", kind: "review_outstanding", channel: "email_preview", sent_at: ago(6) },
      { id: crypto.randomUUID(), customer_id: "CU-00436", document_code: "RES", kind: "review_outstanding", channel: "email_preview", sent_at: ago(9) },
    ],
    reminder_preferences: [],
    activity_log: activity,
  };
}
