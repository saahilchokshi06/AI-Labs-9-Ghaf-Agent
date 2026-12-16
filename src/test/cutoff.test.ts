import { describe, expect, it } from "vitest";
import { cutoffFor, cutoffText } from "@/lib/cutoff";
import { plainSource } from "@/lib/plain-source";

const today = new Date("2026-12-15T08:00:00Z"); // 15 Dec 2026, noon in Dubai

describe("cutoffFor (Doc07 s3 rules as dates)", () => {
  it("counts issued_within back from today", () => {
    expect(cutoffFor({ valid_rule: "Signed, and names each person who may operate the account", issued_within: "12 months" }, "en", today))
      .toEqual({ lead: "Send one issued on or after", date: "15 Dec 2025" });
  });
  it("gives the utility-bill date and the tenancy option for proof of address", () => {
    expect(cutoffText({ valid_rule: "A tenancy contract must be in force", issued_within: "3 months for a utility bill" }, "en", today))
      .toBe("Send a utility bill issued on or after 15 Sept 2026, or a tenancy contract that is in force.".replace("Sept", new Date(2026, 8, 15).toLocaleDateString("en-GB", { month: "short" })));
  });
  it("needs 30 days left on a trade license", () => {
    expect(cutoffFor({ valid_rule: "Not expired, with 30 days or more before it expires", issued_within: "No limit" }, "en", today)?.date).toBe("14 Jan 2027");
  });
  it("needs an ID still valid today", () => {
    expect(cutoffFor({ valid_rule: "Not expired", issued_within: "No limit" }, "en", today)?.date).toBe("15 Dec 2026");
  });
  it("uses the Dubai day: 00:30 on 17 Dec in Dubai is still 16 Dec in London", () => {
    expect(cutoffFor({ valid_rule: "Not expired", issued_within: "No limit" }, "en", new Date("2026-12-16T20:30:00Z"))?.date).toBe("17 Dec 2026");
    expect(cutoffFor({ valid_rule: "Not expired", issued_within: "No limit" }, "en", new Date("2026-12-16T19:59:00Z"))?.date).toBe("16 Dec 2026");
  });
  it("has no date for a rule without one", () => {
    expect(cutoffFor({ valid_rule: "The latest version with all amendments", issued_within: "No limit" }, "en", today)).toBeNull();
  });
  it("uses Western digits in Arabic", () => {
    expect(cutoffFor({ valid_rule: "Not expired", issued_within: "No limit" }, "ar", today)?.date).toMatch(/15.*2026/);
  });
});

describe("plainSource", () => {
  it("names the policy and section in plain words", () => {
    expect(plainSource("Source: Doc07 s6; periodic_review", "en")).toBe("Ghaf Bank's document policy, section 6 · your review record");
    expect(plainSource("Source: Doc07 s6, s7", "en")).toBe("Ghaf Bank's document policy, sections 6 and 7");
  });
  it("hides an empty source", () => {
    expect(plainSource("Source: Not provided.", "en")).toBe("");
  });
  it("works in Arabic", () => {
    expect(plainSource("المصدر: Doc07 s3؛ document_rules", "ar")).toBe("سياسة المستندات في بنك الغاف، القسم 3 · قواعد المستندات لدينا");
  });
});
