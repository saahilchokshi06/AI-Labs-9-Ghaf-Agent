import { z } from "zod";
import { requirements } from "./document-check";
import type { StaffRole } from "./staff";
import { customerIdSchema } from "./accounts";

export const VALID_RULE_OPTIONS = [
  "Not expired",
  "Not expired, with 30 days or more before it expires",
  "A tenancy contract must be in force",
  "Approved by the firm's board",
  "All pages of each month",
  "Issued by the company register",
  "Signed by the auditor",
  "The latest version",
  "The latest version with all amendments",
  "Signed, and names each person who may operate the account",
  "Shows every owner of 25% or more",
  "Signed by an owner or director",
] as const;
export const ISSUE_OPTIONS = [
  "No limit",
  "1 months",
  "2 months",
  "3 months",
  "6 months",
  "12 months",
  "18 months",
  "24 months",
  "3 months for a utility bill",
] as const;
const text = z.string().trim().min(1).max(1500);
const customerText = text.refine(
  (s) => !/\b(accepted|approved|rejected|refused)\b/i.test(s),
  "Use service-only customer text.",
);
export const ruleChangesSchema = z
  .object({
    valid_rule: z.enum(VALID_RULE_OPTIONS),
    issued_within: z.enum(ISSUE_OPTIONS),
    rule_en: customerText,
    rule_ar: customerText,
  })
  .strict()
  .refine((c) => requirements(c, { confirmations: {} }).supported, "Choose supported rules.");
export const proposalSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["rule", "extra"]),
    documentCode: z.string().regex(/^[A-Z]{2,3}$/),
    customerId: customerIdSchema.optional(),
    baseVersion: z.number().int().nonnegative(),
    changes: ruleChangesSchema.optional(),
    reason: text,
    reasonEn: customerText,
    reasonAr: customerText,
    source: z
      .string()
      .trim()
      .regex(/^Doc07 s\d+(?:\.\d+)?(?:[,; ]s?\d+(?:\.\d+)?)*$/),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      (v.kind === "extra" && !v.customerId) ||
      (v.kind === "rule" && (!v.changes || v.customerId))
    )
      ctx.addIssue({ code: "custom", message: "Complete the proposal." });
  });
export const decisionSchema = z
  .object({
    batchId: z.uuid(),
    ids: z
      .array(z.uuid())
      .min(1)
      .max(100)
      .refine((ids) => new Set(ids).size === ids.length),
    decision: z.enum(["approved", "returned"]),
    reason: text,
    mode: z.enum(["single", "bulk"]),
  })
  .strict()
  .refine((v) => v.mode === "bulk" || v.ids.length === 1);
export type SetupChanges = z.infer<typeof ruleChangesSchema>;
export interface SetupRule {
  document_code: string;
  document_type: string | null;
  who_sends_it: string | null;
  valid_rule: string | null;
  issued_within: string | null;
  source: string | null;
  version: number;
  rule_en?: string;
  rule_ar?: string;
}
export interface SetupProposal {
  id: string;
  kind: "rule" | "extra";
  document_code: string;
  customer_id: string | null;
  proposed_by: string;
  proposed_role: string;
  base_version: number;
  changes: Partial<SetupChanges>;
  reason: string;
  reason_en: string;
  reason_ar: string;
  source: string;
  status: string;
  batch_id: string | null;
  created_at: string;
}
export interface SetupActivity {
  id: string;
  proposal_id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  reason: string;
  mode: string;
  created_at: string;
}
export interface ExtraRequest {
  id: string;
  documentCode: string;
  reasonEn: string;
  reasonAr: string;
  openedAt: string | null;
  sentAt: string | null;
  effectiveAt: string;
}
export const canProposeSetup = (role: string) =>
  role === "compliance_officer" || role === "senior_compliance_officer";
export const canDecideSetup = (
  actor: { id: string; role: StaffRole },
  p: Pick<SetupProposal, "proposed_by" | "status">,
) =>
  actor.role === "senior_compliance_officer" &&
  p.proposed_by !== actor.id &&
  p.status === "pending";
export function setupEffective(
  batch: { effective_at: string; undone_at: string | null },
  nowMs: number,
) {
  return !batch.undone_at && Date.parse(batch.effective_at) <= nowMs;
}
export function setupCanUndo(
  batch: { effective_at: string; undone_at: string | null; actor_id: string },
  actor: string,
  nowMs: number,
) {
  return batch.actor_id === actor && !batch.undone_at && nowMs < Date.parse(batch.effective_at);
}
export function extraBadge(
  request: Pick<ExtraRequest, "openedAt" | "sentAt">,
): "new" | "pending" | null {
  return request.sentAt ? null : request.openedAt ? "pending" : "new";
}
export function filterSetupProposals(
  rows: SetupProposal[],
  filters: { kind: string; document: string; author: string; from: string; to: string },
) {
  return rows.filter(
    (p) =>
      (!filters.kind || p.kind === filters.kind) &&
      (!filters.document || p.document_code === filters.document) &&
      (!filters.author || p.proposed_by === filters.author) &&
      (!filters.from || p.created_at.slice(0, 10) >= filters.from) &&
      (!filters.to || p.created_at.slice(0, 10) <= filters.to),
  );
}
export function mergeExtraCodes(base: string[], requests: ExtraRequest[], held: Set<string>) {
  return [
    ...new Set([
      ...base,
      ...requests.filter((r) => !held.has(r.documentCode)).map((r) => r.documentCode),
    ]),
  ];
}
