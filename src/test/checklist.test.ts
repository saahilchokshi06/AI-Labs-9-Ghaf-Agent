import { describe, expect, it } from "vitest";
import { evaluateEligibility, maskLast4, profileUnlocked, type Profile } from "@/lib/checklist";

const groups = new Map([["AE", "A"], ["GB", "A"], ["AL", "B"], ["AO", "C"], ["IR", "D"]]);
const industries = new Map([
  ["Investment funds", "Higher risk"], ["Licensed payment and stored value firms", "Higher risk"],
  ["Money exchange, remittance or payment services without a license", "Refused"], ["Licensed money exchange and remittance firms", "Higher risk"],
  ["Gambling, betting and lotteries", "Refused"], ["Real estate brokers and developers", "Higher risk"],
  ["Charities and fundraising without a license", "Refused"], ["Licensed charities and non-profit organizations", "Higher risk"],
]);
const base: Profile = {
  customer_id: "CU-09002", full_name: "A", position: "B", work_email: "a@b.example", preferred_language: "en", mobile: null,
  legal_name: "X LLC", trading_name: null, trade_licence_number: "123456", country_incorporated: "AE", business_type: "Other",
  year_established: 2020, employees_band: "1-9", owned_outside_uae: false, owner_countries: [], holds_financial_licence: false,
  regulator: null, licence_types: [], licence_number: null, sectors: ["none"], sanctioned_links: ["none"], holds_bank_account: false, owners_25pct: 1,
  account_operators: 1, sections_saved: ["A", "B", "C", "D", "E"], completed_at: "2026-01-01", confirmed_at: "2026-01-01",
};
const codes = (p: Partial<Profile>) => { const e = evaluateEligibility({ ...base, ...p }, groups, industries); return e.kind === "checklist" ? e.items.map((i) => i.code) : e.reasons; };

describe("checklist from the profile (Doc07 s3)", () => {
  it("everyone sends TL, MOA, SHR, RES, ADR, IDO and IDS", () => {
    expect(codes({})).toEqual(["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS"]);
  });
  it("one IDO per 25% owner and one IDS per operator", () => {
    const e = evaluateEligibility({ ...base, owners_25pct: 3, account_operators: 2 }, groups, industries);
    expect(e.kind === "checklist" && e.items.find((i) => i.code === "IDO")?.count).toBe(3);
    expect(e.kind === "checklist" && e.items.find((i) => i.code === "IDS")?.count).toBe(2);
  });
  it("BNK only with a bank account", () => {
    expect(codes({ holds_bank_account: true })).toContain("BNK");
    expect(codes({})).not.toContain("BNK");
  });
  it("CGS when incorporated outside the UAE (Group A)", () => {
    expect(codes({ country_incorporated: "GB" })).toContain("CGS");
  });
  it("licensed financial firm sends LIC, AML, FIN and SOF (higher risk)", () => {
    expect(codes({ business_type: "Licensed payment or financial firm", holds_financial_licence: true })).toEqual(expect.arrayContaining(["LIC", "AML", "FIN", "SOF"]));
  });
  it("investment fund sends FIN, FOD, FML and SOF, each once", () => {
    const c = codes({ business_type: "Investment fund or asset manager" });
    expect(c).toEqual(expect.arrayContaining(["FIN", "FOD", "FML", "SOF"]));
    expect(c.filter((x) => x === "FIN")).toHaveLength(1);
  });
  it("a higher-risk sector adds SOF and flags higher risk", () => {
    const e = evaluateEligibility({ ...base, sectors: ["real_estate"] }, groups, industries);
    expect(e.kind === "checklist" && e.higherRisk).toBe(true);
    expect(codes({ sectors: ["real_estate"] })).toContain("SOF");
  });
});

describe("no checklist: a person contacts the customer (Doc07 s2.2, s2.3)", () => {
  it("country group B, C or D", () => {
    for (const c of ["AL", "AO", "IR"]) expect(codes({ country_incorporated: c })).toEqual(["country"]);
  });
  it("unlisted country", () => { expect(codes({ country_incorporated: "ZZ" })).toEqual(["country"]); });
  it("owner in a Group D or unlisted country", () => {
    expect(codes({ owned_outside_uae: true, owner_countries: ["IR"] })).toEqual(["owner_country"]);
    expect(codes({ owned_outside_uae: true, owner_countries: ["GB"] })).not.toContain("owner_country");
  });
  it("refused industry", () => { expect(codes({ sectors: ["gambling"] })).toEqual(["industry"]); });
  it("money exchange or charity without a licence is refused; with one it is higher risk", () => {
    expect(codes({ sectors: ["money_exchange"] })).toEqual(["industry"]);
    expect(codes({ sectors: ["charities"] })).toEqual(["industry"]);
    expect(codes({ sectors: ["money_exchange"], holds_financial_licence: true })).toContain("SOF");
  });
  it("payment firm without a licence is refused", () => {
    expect(codes({ business_type: "Licensed payment or financial firm" })).toEqual(["industry"]);
  });
});

describe("profile lock and masking", () => {
  it("prefilled but not confirmed stays locked", () => {
    expect(profileUnlocked({ ...base, confirmed_at: null })).toBe(false);
    expect(profileUnlocked(base)).toBe(true);
    expect(profileUnlocked({ ...base, legal_name: null })).toBe(false);
  });
  it("shows only the last 4 characters", () => {
    expect(maskLast4("DED-784512")).toBe("••••••4512");
    expect(maskLast4("123")).toBe("123");
  });
});

describe("Doc08 5.3 links to listed countries", () => {
  it("any ticked country sends the profile to a compliance officer, no checklist", () => {
    expect(codes({ sanctioned_links: ["SY"] })).toEqual(["sanctioned_link"]);
  });
  it("none of these keeps the checklist", () => {
    expect(codes({ sanctioned_links: ["none"] })).toContain("TL");
  });
  it("the question must be answered before the profile unlocks", () => {
    expect(profileUnlocked({ ...base, sanctioned_links: [] })).toBe(false);
    expect(profileUnlocked({ ...base, sanctioned_links: ["none", "IR"] })).toBe(false);
  });
});

describe("Appendix B refused industries", () => {
  it("weapons and adult entertainment are refused", () => {
    const ind = new Map([...industries, ["Weapons, ammunition and military equipment", "Refused"], ["Adult entertainment", "Refused"]]);
    for (const s of ["weapons", "adult"]) {
      const e = evaluateEligibility({ ...base, sectors: [s] }, groups, ind);
      expect(e.kind).toBe("referral");
    }
  });
});
