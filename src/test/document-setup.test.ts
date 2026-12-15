import { describe, it, expect } from "vitest";
import {
  canProposeSetup,
  canDecideSetup,
  setupEffective,
  setupCanUndo,
  ruleChangesSchema,
  proposalSchema,
  decisionSchema,
  extraBadge,
  filterSetupProposals,
  mergeExtraCodes,
  type SetupProposal,
} from "../lib/document-setup";
import { evaluateDocument } from "../lib/document-check";
import { getReply } from "../lib/chat";
const id = "10000000-0000-4000-8000-000000000001";
const rule = {
  valid_rule: "Not expired" as const,
  issued_within: "No limit" as const,
  rule_en: "Must be current.",
  rule_ar: "يجب أن يكون سارياً.",
};
const proposal: SetupProposal = {
  id,
  kind: "extra",
  document_code: "SOF",
  customer_id: "CU-00436",
  proposed_by: "CO-01",
  proposed_role: "compliance_officer",
  base_version: 0,
  changes: {},
  reason: "Doc07 s7",
  reason_en: "Send a statement.",
  reason_ar: "أرسل بياناً.",
  source: "Doc07 s7",
  status: "pending",
  batch_id: null,
  created_at: "2026-12-14T06:00:00Z",
};
describe("document setup permissions", () => {
  it("both compliance roles propose, service officer cannot", () => {
    expect(canProposeSetup("compliance_officer")).toBe(true);
    expect(canProposeSetup("senior_compliance_officer")).toBe(true);
    expect(canProposeSetup("service_officer")).toBe(false);
  });
  it("a different senior officer decides; no self-decision or old proposal", () => {
    expect(canDecideSetup({ id: "SCO-01", role: "senior_compliance_officer" }, proposal)).toBe(
      true,
    );
    expect(canDecideSetup({ id: "CO-01", role: "compliance_officer" }, proposal)).toBe(false);
    expect(
      canDecideSetup(
        { id: "SCO-01", role: "senior_compliance_officer" },
        { ...proposal, proposed_by: "SCO-01" },
      ),
    ).toBe(false);
    expect(
      canDecideSetup(
        { id: "SCO-01", role: "senior_compliance_officer" },
        { ...proposal, status: "approved" },
      ),
    ).toBe(false);
  });
});
describe("activation and Undo", () => {
  const start = Date.parse("2026-12-14T07:00:00Z");
  const batch = { effective_at: "2026-12-14T07:00:10Z", undone_at: null, actor_id: "SCO-01" };
  it("keeps old version for ten seconds, activates at the boundary", () => {
    expect(setupEffective(batch, start + 9999)).toBe(false);
    expect(setupEffective(batch, start + 10000)).toBe(true);
  });
  it("Undo is actor-only and expires exactly at ten seconds", () => {
    expect(setupCanUndo(batch, "SCO-01", start + 9999)).toBe(true);
    expect(setupCanUndo(batch, "SCO-01", start + 10000)).toBe(false);
    expect(setupCanUndo(batch, "CO-01", start)).toBe(false);
  });
  it("undone changes never activate", () => {
    expect(setupEffective({ ...batch, undone_at: "2026-12-14T07:00:05Z" }, start + 20000)).toBe(
      false,
    );
  });
});
describe("supported rules and bilingual proposals", () => {
  it("rejects new rule types and unsupported age limits", () => {
    expect(ruleChangesSchema.safeParse({ ...rule, valid_rule: "AI decides" }).success).toBe(false);
    expect(ruleChangesSchema.safeParse({ ...rule, issued_within: "120 months" }).success).toBe(
      false,
    );
  });
  it("requires both language versions", () => {
    expect(ruleChangesSchema.safeParse({ ...rule, rule_ar: "" }).success).toBe(false);
    expect(
      proposalSchema.safeParse({
        id,
        kind: "extra",
        documentCode: "SOF",
        customerId: "CU-00436",
        baseVersion: 0,
        reason: "policy",
        reasonEn: "Send it.",
        reasonAr: "",
        source: "Doc07 s7",
      }).success,
    ).toBe(false);
  });
  it("requires a source and a reason", () => {
    expect(
      proposalSchema.safeParse({
        id,
        kind: "extra",
        documentCode: "SOF",
        customerId: "CU-00436",
        baseVersion: 0,
        reason: "",
        reasonEn: "Send it.",
        reasonAr: "أرسله.",
        source: "Unverified",
      }).success,
    ).toBe(false);
  });
  it("forbids customer approval wording", () => {
    expect(ruleChangesSchema.safeParse({ ...rule, rule_en: "Approved" }).success).toBe(false);
  });
  it("passes supported rule values into the unchanged evaluator", () => {
    expect(
      evaluateDocument(
        rule,
        { confirmations: {}, expiryDate: "2026-12-13", language: "en" },
        "2026-12-14",
      ).outcome,
    ).toBe("fix");
    expect(
      evaluateDocument(
        rule,
        { confirmations: {}, expiryDate: "2026-12-14", language: "en" },
        "2026-12-14",
      ).outcome,
    ).toBe("passed");
  });
  it("requires distinct items and a bulk reason", () => {
    expect(
      decisionSchema.safeParse({
        batchId: id,
        ids: [id, id],
        decision: "approved",
        reason: "Checked",
        mode: "bulk",
      }).success,
    ).toBe(false);
    expect(
      decisionSchema.safeParse({
        batchId: id,
        ids: [id],
        decision: "returned",
        reason: "",
        mode: "bulk",
      }).success,
    ).toBe(false);
  });
});
describe("customer requests", () => {
  it("New changes to Pending on open and disappears on upload", () => {
    expect(extraBadge({ openedAt: null, sentAt: null })).toBe("new");
    expect(extraBadge({ openedAt: "2026-12-14", sentAt: null })).toBe("pending");
    expect(extraBadge({ openedAt: "2026-12-14", sentAt: "2026-12-14" })).toBe(null);
  });
  it("does not duplicate base codes or add held valid codes", () => {
    const r = (documentCode: string) => ({
      id,
      documentCode,
      reasonEn: "Send it.",
      reasonAr: "أرسله.",
      openedAt: null,
      sentAt: null,
      effectiveAt: "2026-12-14",
    });
    expect(mergeExtraCodes(["ADR"], [r("ADR"), r("TL"), r("SOF")], new Set(["TL"]))).toEqual([
      "ADR",
      "SOF",
    ]);
  });
  it("select-all pool includes only filtered rows", () => {
    const rows = filterSetupProposals(
      [
        proposal,
        { ...proposal, id: "2", document_code: "FIN" },
        { ...proposal, id: "3", proposed_by: "SCO-01" },
      ],
      { kind: "extra", document: "SOF", author: "CO-01", from: "2026-12-14", to: "2026-12-14" },
    );
    expect(rows.map((r) => r.id)).toEqual([id]);
  });
  it("extra chat uses the shared reply seam and respects profile lock", () => {
    const ctx = {
      lang: "en" as const,
      toSend: 4,
      sent: 0,
      held: 4,
      extraDocument: { name: "Statement", reason: "Please send it." },
    };
    expect(getReply("extra_request", "", ctx)).toBe(
      "We need one more document from you: Statement. Please send it.",
    );
    expect(getReply("extra_request", "", { ...ctx, profileLocked: true })).not.toContain(
      "Statement",
    );
  });
});
