import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  proposalSchema,
  decisionSchema,
  type SetupProposal,
  type SetupActivity,
} from "./document-setup";

const deskSchema = z
  .object({
    kind: z.string().optional(),
    document: z.string().optional(),
    author: z.string().optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    page: z.number().int().nonnegative().optional(),
  })
  .strict()
  .optional();
export const getDocumentSetup = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => deskSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { requireStaff } = await import("./viewer.server");
    const viewer = await requireStaff(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { liveSetupRules } = await import("./document-setup.server");
    let query = supabaseAdmin
      .from("document_setup_proposals")
      .select("*", { count: "exact" })
      .eq("status", "pending")
      .order("created_at");
    if (data?.kind && ["rule", "extra"].includes(data.kind)) query = query.eq("kind", data.kind);
    if (data?.document) query = query.eq("document_code", data.document);
    if (data?.author) query = query.eq("proposed_by", data.author);
    if (data?.from && /^\d{4}-\d{2}-\d{2}$/.test(data.from))
      query = query.gte("created_at", `${data.from}T00:00:00+04:00`);
    if (data?.to && /^\d{4}-\d{2}-\d{2}$/.test(data.to))
      query = query.lte("created_at", `${data.to}T23:59:59.999999+04:00`);
    const page = Math.min(data?.page ?? 0, 100000);
    const [rules, { data: proposals, error, count }, { data: undoBatches, error: ue }] =
      await Promise.all([
        liveSetupRules(),
        query.range(page * 100, page * 100 + 99),
        supabaseAdmin
          .from("document_setup_batches")
          .select("id,effective_at,decision,proposal_ids")
          .eq("actor_id", viewer.accountId)
          .is("undone_at", null)
          .gt("effective_at", new Date().toISOString())
          .order("created_at", { ascending: false })
          .limit(1),
      ]);
    if (error || ue) throw new Error("Could not load document setup.");
    const batch = undoBatches?.[0];
    return {
      rules,
      proposals: (proposals ?? []) as unknown as SetupProposal[],
      total: count ?? 0,
      undoBatch: batch
        ? {
            batchId: batch.id,
            effectiveAt: batch.effective_at,
            decision: batch.decision,
            count: batch.proposal_ids.length,
          }
        : null,
    };
  });
export const getDocumentSetupHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({ code: z.string().regex(/^[A-Z]{2,3}$/), page: z.number().int().nonnegative() })
      .strict()
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: history, error } = await supabaseAdmin.rpc("get_document_setup_history", {
      p_code: data.code,
      p_page: data.page,
    });
    if (error) throw new Error("Could not load history.");
    return history as unknown as {
      activity: SetupActivity[];
      versions: {
        id: string;
        version: number;
        batch_id: string;
        effective_at: string;
        undone_at: string | null;
      }[];
      total: number;
    };
  });
export const proposeDocumentSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => proposalSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { data: result, error } = await context.supabase.rpc("propose_document_setup_logged", {
      p_id: data.id,
      p_kind: data.kind,
      p_code: data.documentCode,
      p_customer: data.customerId ?? (null as unknown as string),
      p_base: data.baseVersion,
      p_changes: data.changes ?? {},
      p_reason: data.reason,
      p_en: data.reasonEn,
      p_ar: data.reasonAr,
      p_source: data.source,
    });
    if (error) throw new Error(error.message);
    const reply = z.object({ blocked: z.boolean(), id: z.string().optional() }).parse(result);
    if (reply.blocked) throw new Error("We hold a valid copy. Doc07 s6: we use it again.");
    return { id: reply.id };
  });
export const decideDocumentSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => decisionSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { data: result, error } = await context.supabase.rpc("decide_document_setup_logged", {
      p_batch: data.batchId,
      p_ids: data.ids,
      p_decision: data.decision,
      p_reason: data.reason,
      p_mode: data.mode,
    });
    if (error) throw new Error(error.message);
    const reply = z.object({ blocked: z.boolean(), effectiveAt: z.string().optional() }).parse(result);
    if (reply.blocked) throw new Error("We hold a valid copy. Doc07 s6: we use it again.");
    if (!reply.effectiveAt) throw new Error("Could not save the decision.");
    return { effectiveAt: reply.effectiveAt, batchId: data.batchId };
  });
export const undoDocumentSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ batchId: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { error } = await context.supabase.rpc("undo_document_setup", { p_batch: data.batchId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const openExtraDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    const { resolveViewer } = await import("./viewer.server");
    const viewer = await resolveViewer(context);
    if (!viewer || viewer.role !== "customer") throw new Error("Unauthorized");
    const { error } = await context.supabase.rpc("open_customer_document_request", {
      p_id: data.id,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
