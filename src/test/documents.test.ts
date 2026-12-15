import { describe, expect, it } from "vitest";
import { canReplaceUpload, countPdfPages, latestPerSlot, reviewStatusFor, sniffFileType } from "@/lib/documents";

describe("documents page rules", () => {
  it("shows only the newest file per document and slot", () => {
    const m = latestPerSlot([
      { id: "a", document_code: "TL", slot: 1, uploaded_at: "2026-12-01T10:00:00Z" },
      { id: "b", document_code: "TL", slot: 1, uploaded_at: "2026-12-02T10:00:00Z" },
      { id: "c", document_code: "IDO", slot: 2, uploaded_at: "2026-12-01T10:00:00Z" },
    ]);
    expect(m.get("TL:1")?.id).toBe("b");
    expect(m.get("IDO:2")?.id).toBe("c");
  });
  it("Replace stays open until a service officer takes a passed document", () => {
    expect(canReplaceUpload("passed", "new")).toBe(true);
    expect(canReplaceUpload("passed", "in_progress")).toBe(false);
    expect(canReplaceUpload("fix", null)).toBe(true);
  });
  it("maps ticket status to the review status", () => {
    expect(reviewStatusFor(null)).toBe("waiting");
    expect(reviewStatusFor("awaiting_compliance")).toBe("checked");
    expect(reviewStatusFor("closed")).toBe("decided");
  });
  it("trusts the file bytes, not the name", () => {
    expect(sniffFileType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffFileType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffFileType(new TextEncoder().encode("MZ fake.pdf"))).toBeNull();
    expect(countPdfPages(new TextEncoder().encode("<< /Type /Pages >> << /Type /Page >> << /Type/Page >>"))).toBe(2);
  });
});
