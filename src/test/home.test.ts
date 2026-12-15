import { describe, expect, it } from "vitest";
import { getReply } from "@/lib/chat";
import { groupRules, REQUIREMENT_GROUPS } from "@/lib/required-docs";

const ctx = { lang: "en" as const, toSend: 0, sent: 0, held: 0, audience: "public" as const };

describe("public assistant", () => {
  it("hands over requests for a person or more time", () => {
    expect(getReply("person", "Talk to a person", ctx)).toBe("A person will review it.");
    expect(getReply("free_text", "Can I have more time?", ctx)).toBe("A person will review it.");
  });
  it("asks visitors to log in for their review", () => {
    expect(getReply("status", "Where is my review?", ctx)).toMatch(/log in/i);
  });
  it("lists Doc07 s3 documents and never promises an outcome", () => {
    const r = getReply("what_to_send", "What do I need to send?", ctx);
    for (const c of ["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS", "BNK", "CGS", "SOF"]) expect(r).toContain(c);
    expect(r).not.toMatch(/accepted|approved|rejected|refused/i);
  });
});

describe("required documents grouping", () => {
  it("follows Doc07 s3", () => {
    expect(REQUIREMENT_GROUPS.find((g) => g.group === "all")?.codes).toEqual(["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS"]);
    expect(REQUIREMENT_GROUPS.find((g) => g.group === "fund")?.codes).toEqual(["FIN", "FOD", "FML"]);
    const g = groupRules([{ code: "FIN", name: "F", validRule: "", issuedWithin: "" }]);
    expect(g.find((x) => x.group === "licensed")?.rules).toHaveLength(1);
    expect(g.find((x) => x.group === "fund")?.rules).toHaveLength(1);
  });
});
