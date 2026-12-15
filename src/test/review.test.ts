import { describe, expect, it } from "vitest";
import { splitReview, isExceptionRequest, type ReviewRow } from "@/lib/review";

const row = (code: string, holds: string | null, valid: string | null): ReviewRow => ({
  document_code: code, document_type: code, ghaf_holds_document: holds,
  held_still_valid_and_current_at_review: valid, why_not_valid_or_current: null, rule: null,
});

describe("splitReview", () => {
  it("holds a document only when both flags are 'Yes'", () => {
    const { held, toSend } = splitReview([
      row("TL", "Yes", "Yes"), row("MOA", "No", "Yes"), row("ADR", "Yes", "No"), row("RES", null, null),
    ]);
    expect(held.map((r) => r.document_code)).toEqual(["TL"]);
    expect(toSend.map((r) => r.document_code)).toEqual(["MOA", "ADR", "RES"]);
  });
});

describe("isExceptionRequest", () => {
  it("spots requests for an exception or more time", () => {
    expect(isExceptionRequest("Can I have more time?")).toBe(true);
    expect(isExceptionRequest("I need an exception")).toBe(true);
    expect(isExceptionRequest("أحتاج مهلة")).toBe(true);
    expect(isExceptionRequest("What do I send?")).toBe(false);
  });
});
