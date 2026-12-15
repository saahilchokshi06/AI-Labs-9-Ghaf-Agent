import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildCustomerReview } from "./review.server";
import { canReplaceUpload, latestPerSlot, documentReviewStatus, type CheckOutcome, type DocumentSlot } from "./documents";

type UploadRow = { id: string; document_code: string; slot: number; file_name: string; mime_type: string; uploaded_at: string; page_count: number | null; submission_key: string | null; file_path: string; replaces_document_id: string | null };

async function loadUploads(customerId: string) {
  const { data, error } = await supabaseAdmin.from("document_uploads")
    .select("id, document_code, slot, file_name, mime_type, uploaded_at, page_count, submission_key, file_path, replaces_document_id")
    .eq("customer_id", customerId).order("uploaded_at", { ascending: false });
  if (error) throw new Error("Could not load your documents.");
  const rows = (data ?? []) as UploadRow[];
  const keys = rows.map((r) => r.submission_key).filter((k): k is string => !!k);
  const [{ data: checks }, { data: tickets }] = keys.length ? await Promise.all([
    supabaseAdmin.from("document_check_log").select("submission_key, outcome, rule_failed, cutoff_date").in("submission_key", keys),
    supabaseAdmin.from("tickets").select("current_submission_key, status").is("merged_into",null).in("current_submission_key", keys),
  ]) : [{ data: [] }, { data: [] }];
  const checkBy = new Map((checks ?? []).map((c) => [c.submission_key, c]));
  // A ticket follows its latest file (current_submission_key), so a reopened ticket maps to the new upload only.
  const ticketBy = new Map((tickets ?? []).map((t) => [`doc:${t.current_submission_key}`, t.status]));
  const {data:messages,error:messageError}=await supabaseAdmin.from('ticket_messages').select('document_code').eq('customer_id',customerId).is('resolved_at',null);
  if(messageError) throw new Error('Could not load officer requests.');
  const requestedCodes=new Set((messages??[]).map(m=>m.document_code));
  return { rows, checkBy, ticketBy, requestedCodes };
}

export async function buildDocumentSlots(customerId: string): Promise<{ unlocked: boolean; referral: boolean; slots: DocumentSlot[]; history: UploadRow[] }> {
  const review = await buildCustomerReview(customerId);
  if (!review.unlocked || review.referral) return { unlocked: review.unlocked, referral: review.referral, slots: [], history: [] };
  const { rows, checkBy, ticketBy, requestedCodes } = await loadUploads(customerId);
  const latest = latestPerSlot(rows);
  const slots: DocumentSlot[] = [];
  for (const r of review.rows) {
    const held = r.ghaf_holds_document === "Yes" && r.held_still_valid_and_current_at_review === "Yes";
    const count = held ? 1 : Math.max(1, r.slots ?? 1);
    for (let slot = 1; slot <= count; slot++) {
      const u = held ? undefined : latest.get(`${r.document_code}:${slot}`);
      const check = u?.submission_key ? checkBy.get(u.submission_key) : undefined;
      const ticket = u?.submission_key ? ticketBy.get(`doc:${u.submission_key}`) ?? null : null;
      const outcome = (check?.outcome ?? null) as CheckOutcome | null;
      slots.push({
        documentCode: r.document_code, documentType: r.document_type ?? r.document_code, slot, slots: count, held,
        ...(r.extraRequest ? { extraRequest: r.extraRequest } : {}),
        latest: u ? { id: u.id, fileName: u.file_name, mimeType: u.mime_type, uploadedAt: u.uploaded_at, pageCount: u.page_count,
          outcome, ruleFailed: check?.rule_failed ?? null, cutoffDate: check?.cutoff_date ?? null,
          reviewStatus: documentReviewStatus(ticket,requestedCodes.has(r.document_code)), canReplace: canReplaceUpload(outcome, ticket) } : null,
      });
    }
  }
  return { unlocked: true, referral: false, slots, history: rows };
}

export async function signedPreviewUrl(path: string): Promise<string> {
  const { data, error } = await supabaseAdmin.storage.from("customer-documents").createSignedUrl(path, 300);
  if (error || !data) throw new Error("Could not open this file.");
  return data.signedUrl;
}
