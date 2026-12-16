/**
 * Demo build only: the Insights figures, counted the same way as get_staff_insights in the live database
 * (drizzle/migrations/0024, 0027, 0028). Days are Dubai days. Two differences, both listed for the live database:
 * staff notes on a waiting ticket and a new call time are not counted as a document request.
 */
import { ageBucket, failedCheckGroup, medianDays } from "@/lib/insights";

type Row = Record<string, unknown>;
const DAY = 86_400_000;
const dubaiDay = (iso: unknown) => new Date(Date.parse(String(iso)) + 4 * 3_600_000).toISOString().slice(0, 10);
const NOTES = ["staff_note", "contact_email_draft", "contact_call"];
const ASKS = ["ask_customer", "ask_new_file"], RETURNS = ["return", "return_to_officer"], APPROVES = ["approve", "accept_document"];

export function demoInsights(table: (name: string) => Row[], args: Row, now: Date = new Date()): Row {
  const from = String(args.p_from), to = String(args.p_to), doc = String(args.p_document ?? ""), type = String(args.p_type ?? "");
  const inPeriod = (iso: unknown) => { const d = dubaiDay(iso); return d >= from && d <= to; };
  const count = (keys: string[]) => Object.entries(keys.reduce<Record<string, number>>((m, k) => { m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([key, value]) => ({ key, value })).sort((a, b) => a.key.localeCompare(b.key));
  const docType = type === "" || type === "document_check";

  const matching = table("tickets").filter((t) => !t.merged_into && (!doc || t.document_code === doc) && (!type || t.ticket_type === type));
  const byId = new Map(matching.map((t) => [t.id, t]));
  const opened = matching.filter((t) => inPeriod(t.registered_at));
  const allHistory = table("ticket_history").filter((h) => byId.has(h.ticket_id));
  const history = allHistory.filter((h) => inPeriod(h.created_at));
  const asks = history.filter((h) => h.to_status === "waiting_on_customer" && !NOTES.includes(String(h.action)) && byId.get(h.ticket_id)!.document_code);

  const allChecks = table("document_check_log");
  const checks = allChecks.filter((c) => inPeriod(c.created_at ?? c.evaluated_on) && (!doc || c.document_code === doc)
    && (!type || (type === "document_check" && ["fix", "passed"].includes(String(c.outcome))) || matching.some((t) => t.current_submission_key === c.submission_key)));

  // Agreement: documents the check passed, and whether the officers agreed without asking again or sending it back.
  const passed = new Set(matching.filter((t) => allChecks.some((c) => c.outcome === "passed" && c.submission_key === t.current_submission_key)).map((t) => t.id));
  const on = (rows: Row[], actions: string[]) => new Set(rows.filter((h) => passed.has(h.ticket_id) && actions.includes(String(h.action))).map((h) => h.ticket_id));
  const assessed = on(history, [...APPROVES, ...RETURNS, ...ASKS]);
  const disagreed = on(allHistory, [...ASKS, ...RETURNS]);
  const agreed = [...on(history, APPROVES)].filter((id) => !disagreed.has(id));

  const second = history.filter((h) => ["compliance_officer", "senior_compliance_officer"].includes(String(h.actor_role)) && h.actor_id !== byId.get(h.ticket_id)!.taken_by
    && [...APPROVES, ...RETURNS, "allow_exception", "deny_exception"].includes(String(h.action)));

  const today = Date.parse(dubaiDay(now.toISOString()));
  const open = opened.filter((t) => t.status !== "closed").map((t) => ({ t, age: Math.max(0, Math.round((today - Date.parse(dubaiDay(t.registered_at))) / DAY)) }))
    .sort((a, b) => String(a.t.registered_at).localeCompare(String(b.t.registered_at)) || String(a.t.ticket_code).localeCompare(String(b.t.ticket_code)));
  const closedDays = matching.filter((t) => t.status === "closed" && t.decided_at && inPeriod(t.decided_at)).map((t) => (Date.parse(String(t.decided_at)) - Date.parse(String(t.registered_at))) / DAY);

  const base = table("insights_baseline").find((b) => b.document_code === doc) ?? {};
  const ratio = (key: string) => ({ n: Number(base[`${key}_n`] ?? 0), d: Number(base[`${key}_d`] ?? 0) });
  const requests = count(asks.map((h) => String(byId.get(h.ticket_id)!.document_code)));
  const baseRequests = table("insights_baseline").filter((b) => b.document_code && (!doc || b.document_code === doc) && Number(b.requests) > 0);
  const codes = [...new Set([...baseRequests.map((b) => String(b.document_code)), ...requests.map((r) => r.key)])].sort();
  const uploads = table("document_uploads").filter((u) => docType && inPeriod(u.uploaded_at) && (!doc || u.document_code === doc));

  return {
    generatedAt: now.toISOString(),
    baseline: { held: ratio("held"), asked: ratio("asked"), agreement: ratio("agreement") },
    now: {
      blocked: table("blocked_request_log").filter((b) => docType && inPeriod(b.occurred_at ?? b.created_at ?? now.toISOString()) && (!doc || b.document_code === doc)).length,
      asked: { n: new Set(asks.map((h) => byId.get(h.ticket_id)!.customer_id)).size, d: new Set([...opened.map((t) => t.customer_id), ...history.map((h) => byId.get(h.ticket_id)!.customer_id)]).size },
      agreement: { n: agreed.length, d: assessed.size },
      returns: { n: second.filter((h) => RETURNS.includes(String(h.action))).length, d: second.length },
    },
    statuses: count(open.map((o) => String(o.t.status))),
    ages: count(open.map((o) => ageBucket(o.age))),
    oldest: open[0] ? { code: String(open[0].t.ticket_code), days: open[0].age } : null,
    medianDays: medianDays(closedDays),
    reasons: count(checks.filter((c) => c.outcome === "fix").map((c) => failedCheckGroup(String(c.rule_failed)))),
    baselineReasons: Object.entries((base.reasons ?? {}) as Record<string, number>).map(([key, value]) => ({ key, value })),
    documents: codes.map((key) => ({ key, value: requests.find((r) => r.key === key)?.value ?? 0, baseline: Number(baseRequests.find((b) => b.document_code === key)?.requests ?? 0) })),
    setup: count(table("document_setup_proposals").filter((p) => docType && (!doc || p.document_code === doc)).map((p) => `${p.kind}_${p.status}`)),
    modes: count(table("document_setup_batches").filter((b) => docType && b.decision === "approved").map((b) => String(b.mode))),
    sharedUploads: new Set(uploads.filter((u) => u.source_upload_id).map((u) => u.source_upload_id)).size,
    legacySharedUploads: 0,
    languages: ["ar", "en"].flatMap((key) => {
      const of = checks.filter((c) => c.response_language === key);
      return of.length ? [{ key, total: of.length, fix: of.filter((c) => c.outcome === "fix").length, person: of.filter((c) => c.outcome === "person").length }] : [];
    }),
    documentCodes: table("document_rules").map((r) => String(r.document_code)).sort(),
  };
}
