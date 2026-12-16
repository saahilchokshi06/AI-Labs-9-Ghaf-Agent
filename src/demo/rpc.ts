/**
 * Demo build only: browser versions of the database functions (RPCs) the app calls.
 * They follow what the app expects from each function; they are not copies of the SQL.
 */
import { demoInsights } from "./insights";
import { currentUser, nowIso, table, uuid, nextTicketCode } from "./db";

type Row = Record<string, unknown>;
const UNDO_WINDOW_MS = 5 * 60 * 1000;

function actor(): { id: string; role: string } {
  const user = currentUser();
  const link = table("account_links").find((l) => l.user_id === user?.id);
  const role = table("user_roles").find((r) => r.user_id === user?.id)?.role;
  return { id: String(link?.account_id ?? "unknown"), role: String(role ?? "unknown") };
}
function history(ticket: Row, action: string, to: string, detail: string, from: string | null = null) {
  const a = actor();
  table("ticket_history").push({ id: uuid(), ticket_id: ticket.id, ticket_code: ticket.ticket_code, actor_id: a.id === "unknown" ? "system" : a.id, actor_role: a.role === "unknown" ? "system" : a.role,
    action, from_status: from, to_status: to, detail, created_at: nowIso(), customer_message: null, internal_note: null, outcome: null, reason_key: null, source_submission_key: null });
}
function openTicket(fields: Row): Row {
  const t = nowIso();
  const ticket: Row = { id: uuid(), ticket_code: nextTicketCode(), status: "new", checks: {}, possible_alteration: false, origin: "event", assigned_to: null, taken_by: null,
    decided_by: null, decided_at: null, merged_into: null, registered_at: t, updated_at: t, callback_slot: null, callback_language: null, progress_snapshot: null,
    current_submission_key: null, source_event_key: null, document_code: null, ...fields };
  table("tickets").push(ticket);
  return ticket;
}

/** An upload opens a ticket for its document, or moves the open one to the new file. */
function ticketForUpload(upload: Row) {
  const key = upload.submission_key as string | null;
  const check = table("document_check_log").find((c) => c.submission_key === key);
  const type = check?.outcome === "person" ? "person_review" : "document_check";
  const open = table("tickets").find((t) => t.customer_id === upload.customer_id && t.document_code === upload.document_code && !t.merged_into && t.status !== "closed"
    && (t.ticket_type === "document_check" || t.ticket_type === "person_review"));
  if (open) {
    if (open.current_submission_key === key) return;
    const from = String(open.status);
    Object.assign(open, { current_submission_key: key, status: from === "in_progress" ? from : "new", updated_at: nowIso() });
    history(open, "new_upload", String(open.status), `New file for ${upload.document_code}; Doc07 s3`, from);
    return;
  }
  const ticket = openTicket({ customer_id: upload.customer_id, document_code: upload.document_code, ticket_type: type, current_submission_key: key, source_event_key: `upload:${key}` });
  history(ticket, "register", "new", `${upload.document_code} received; check outcome ${check?.outcome ?? "none"}; Doc07 s3, s7`);
}

function liveRules(): Row[] {
  const now = Date.now();
  const live = new Set(table("document_setup_batches").filter((b) => b.decision === "approved" && !b.undone_at && Date.parse(String(b.effective_at)) <= now).map((b) => b.id));
  return table("document_rules").map((r) => {
    const changes = table("document_setup_proposals").filter((p) => p.kind === "rule" && p.document_code === r.document_code && p.status === "approved" && live.has(p.batch_id))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    const merged: Row = { document_code: r.document_code, document_type: r.document_type, who_sends_it: r.who_sends_it, valid_rule: r.valid_rule, issued_within: r.issued_within, source: r.source, version: changes.length };
    for (const c of changes) Object.assign(merged, c.changes as Row);
    return merged;
  });
}

export async function runRpc(fn: string, args: Row): Promise<unknown> {
  switch (fn) {
    case "record_live_document_setup":
      return null;
    case "get_live_document_setup_rules":
      return liveRules();
    case "get_live_customer_document_requests":
      return table("customer_document_requests")
        .filter((r) => r.customer_id === args.p_customer && !r.retired_at)
        .filter((r) => { const b = table("document_setup_batches").find((x) => x.id === r.batch_id); return !b || (!b.undone_at && Date.parse(String(b.effective_at)) <= Date.now()); })
        .map((r) => ({ id: r.id, documentCode: r.document_code, reasonEn: r.reason_en, reasonAr: r.reason_ar, openedAt: r.opened_at ?? null, sentAt: r.sent_at ?? null, effectiveAt: r.effective_at ?? r.sent_at ?? nowIso() }));
    case "open_customer_document_request": {
      const r = table("customer_document_requests").find((x) => x.id === args.p_id);
      if (r && !r.opened_at) r.opened_at = nowIso();
      return null;
    }
    case "next_customer_id": {
      const max = table("account_links").map((l) => String(l.account_id)).filter((id) => /^CU-09\d{3}$/.test(id)).reduce((m, id) => Math.max(m, Number(id.slice(3))), 9001);
      return `CU-${String(max + 1).padStart(5, "0")}`;
    }
    case "rename_my_business": {
      const user = currentUser();
      const link = table("business_profiles").find((b) => b.user_id === user?.id && b.customer_id === args.p_customer);
      if (!link) throw new Error("Not your business.");
      link.nickname = args.p_nickname;
      table("business_activity_log").push({ id: uuid(), user_id: user?.id, customer_id: args.p_customer, action: "rename", event_key: args.p_event, occurred_at: nowIso() });
      return null;
    }
    case "register_document_ticket": {
      const upload = table("document_uploads").find((u) => u.id === args.p_upload);
      if (!upload) throw new Error("Upload not found.");
      ticketForUpload(upload);
      return null;
    }
    case "ensure_shared_upload_ticket": {
      const upload = table("document_uploads").find((u) => u.submission_key === args.p_key);
      if (upload) ticketForUpload(upload);
      return null;
    }
    case "open_eligibility_ticket": {
      const open = table("tickets").find((t) => t.customer_id === args.p_customer && t.ticket_type === "person_review" && !t.document_code && t.status !== "closed");
      if (open) return open.ticket_code;
      const ticket = openTicket({ customer_id: args.p_customer, ticket_type: "person_review", status: args.p_status, source_event_key: `eligibility:${args.p_customer}` });
      history(ticket, "register", String(args.p_status), String(args.p_detail));
      return ticket.ticket_code;
    }
    case "record_checklist_change": {
      const open = table("tickets").find((t) => t.customer_id === args.p_customer && t.status !== "closed");
      if (open) history(open, "checklist_change", String(open.status), String(args.p_detail), String(open.status));
      return null;
    }
    case "get_staff_insights":
      return demoInsights(table, args);
    case "get_document_setup_history": {
      const proposals = new Set(table("document_setup_proposals").filter((p) => p.document_code === args.p_code).map((p) => p.id));
      const activity = table("document_setup_activity").filter((a) => proposals.has(a.proposal_id)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      const page = Number(args.p_page ?? 0);
      return { activity: activity.slice(page * 50, page * 50 + 50), versions: table("document_rule_versions").filter((v) => v.document_code === args.p_code), total: activity.length };
    }
    case "propose_document_setup":
    case "propose_document_setup_logged": {
      const a = actor();
      const held = args.p_kind === "extra" && table("periodic_review").some((r) => r.customer_id === args.p_customer && r.document_code === args.p_code && r.ghaf_holds_document === "Yes" && r.held_still_valid_and_current_at_review === "Yes");
      if (held) return { blocked: true };
      const id = String(args.p_id);
      if (!table("document_setup_proposals").some((p) => p.id === id)) {
        table("document_setup_proposals").push({ id, kind: args.p_kind, document_code: args.p_code, customer_id: args.p_customer ?? null, proposed_by: a.id, proposed_role: a.role,
          base_version: args.p_base, changes: args.p_changes ?? {}, reason: args.p_reason, reason_en: args.p_en, reason_ar: args.p_ar, source: args.p_source, status: "pending", batch_id: null, created_at: nowIso() });
        table("document_setup_activity").push({ id: uuid(), proposal_id: id, actor_id: a.id, actor_role: a.role, action: "proposed", reason: args.p_reason, mode: "single", batch_id: null, changes: args.p_changes ?? {}, created_at: nowIso() });
      }
      return { blocked: false, id };
    }
    case "decide_document_setup":
    case "decide_document_setup_logged": {
      const a = actor();
      const effectiveAt = new Date(Date.now() + UNDO_WINDOW_MS).toISOString();
      const ids = args.p_ids as string[];
      table("document_setup_batches").push({ id: args.p_batch, actor_id: a.id, decision: args.p_decision, mode: args.p_mode, reason: args.p_reason, proposal_ids: ids, effective_at: effectiveAt, activated_at: null, undone_at: null, created_at: nowIso() });
      for (const p of table("document_setup_proposals").filter((x) => ids.includes(String(x.id)))) {
        p.status = args.p_decision; p.batch_id = args.p_batch;
        table("document_setup_activity").push({ id: uuid(), proposal_id: p.id, actor_id: a.id, actor_role: a.role, action: args.p_decision, reason: args.p_reason, mode: args.p_mode, batch_id: args.p_batch, changes: p.changes, created_at: nowIso() });
        if (args.p_decision === "approved" && p.kind === "extra") {
          table("customer_document_requests").push({ id: uuid(), batch_id: args.p_batch, proposal_id: p.id, customer_id: p.customer_id, document_code: p.document_code, reason_en: p.reason_en, reason_ar: p.reason_ar,
            sent_at: effectiveAt, effective_at: effectiveAt, opened_at: null, retired_at: null });
        }
        if (args.p_decision === "approved" && p.kind === "rule") {
          table("document_rule_versions").push({ id: uuid(), batch_id: args.p_batch, proposal_id: p.id, document_code: p.document_code, changes: p.changes, version: Number(p.base_version) + 1 });
        }
      }
      return { blocked: false, effectiveAt };
    }
    case "undo_document_setup": {
      const batch = table("document_setup_batches").find((b) => b.id === args.p_batch);
      if (!batch || batch.undone_at || Date.parse(String(batch.effective_at)) <= Date.now()) throw new Error("This decision can no longer be undone.");
      batch.undone_at = nowIso();
      for (const p of table("document_setup_proposals").filter((x) => x.batch_id === args.p_batch)) { p.status = "pending"; p.batch_id = null; }
      for (const r of table("customer_document_requests").filter((x) => x.batch_id === args.p_batch)) r.retired_at = nowIso();
      return null;
    }
    case "setup_held_valid":
      return table("periodic_review").some((r) => r.customer_id === args.p_customer && r.document_code === args.p_code && r.ghaf_holds_document === "Yes" && r.held_still_valid_and_current_at_review === "Yes");
    case "has_role": {
      return table("user_roles").some((r) => r.user_id === args._user_id && r.role === args._role);
    }
    default:
      throw new Error(`Demo: database function ${fn} is not available in the preview.`);
  }
}
