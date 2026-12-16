import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { customerIdSchema } from "./accounts";
import type { DocumentSlot } from "./documents";

export const getMyDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ unlocked: boolean; referral: boolean; slots: DocumentSlot[] }> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { buildDocumentSlots } = await import("./documents.server");
    const { slots, unlocked, referral } = await buildDocumentSlots(data.customerId);
    return { unlocked, referral, slots }; // earlier versions never leave the server for customers
  });

export const registerUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    customerId: customerIdSchema, documentCode: z.string().regex(/^[A-Z]{2,3}$/), slot: z.number().int().min(1).max(20),
    submissionKey: z.uuid(), path: z.string().max(300), fileName: z.string().trim().min(1).max(200),
  }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { registerVerifiedUpload } = await import("./documents-write.server");
    return registerVerifiedUpload(data, context.userId);
  });

/** Customers can open only the latest file for a document. */
export const getMyDocumentPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema, uploadId: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ url: string; mimeType: string }> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { buildDocumentSlots, signedPreviewUrl } = await import("./documents.server");
    const { slots, history } = await buildDocumentSlots(data.customerId);
    const latest = slots.find((s) => s.latest?.id === data.uploadId)?.latest;
    const row = history.find((h) => h.id === data.uploadId);
    if (!latest || !row) throw new Error("This file is not available.");
    return { url: await signedPreviewUrl(row.file_path), mimeType: row.mime_type };
  });

export interface StaffUpload { id: string; documentCode: string; slot: number; fileName: string; mimeType: string; uploadedAt: string; pageCount: number | null; replacesId: string | null; isLatest: boolean }

/** Staff see every version, for audit. */
export const getCustomerDocumentsForStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ slots: DocumentSlot[]; uploads: StaffUpload[]; business: string | null; person: string | null; held: Record<string, { issued: string | null; expires: string | null }> }> => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { buildDocumentSlots } = await import("./documents.server");
    const { slots, history } = await buildDocumentSlots(data.customerId);
    const latestIds = new Set(slots.map((s) => s.latest?.id).filter(Boolean));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: profile }, { data: held }] = await Promise.all([
      supabaseAdmin.from("customer_profiles").select("legal_name, full_name").eq("customer_id", data.customerId).maybeSingle(),
      supabaseAdmin.from("periodic_review").select("document_code, held_issue_date, held_expiry_date").eq("customer_id", data.customerId),
    ]);
    return { slots, business: profile?.legal_name ?? null, person: profile?.full_name ?? null,
      held: Object.fromEntries((held ?? []).map((r) => [r.document_code, { issued: r.held_issue_date, expires: r.held_expiry_date }])), uploads: history.map((h) => ({ id: h.id, documentCode: h.document_code, slot: h.slot, fileName: h.file_name, mimeType: h.mime_type,
      uploadedAt: h.uploaded_at, pageCount: h.page_count, replacesId: h.replaces_document_id, isLatest: latestIds.has(h.id) })) };
  });

export const getDocumentPreviewForStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema, uploadId: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ url: string; mimeType: string }> => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("document_uploads").select("file_path, mime_type")
      .eq("id", data.uploadId).eq("customer_id", data.customerId).maybeSingle();
    if (!row) throw new Error("This file is not available.");
    const { signedPreviewUrl } = await import("./documents.server");
    return { url: await signedPreviewUrl(row.file_path), mimeType: row.mime_type };
  });
