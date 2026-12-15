import { describe, expect, it } from "vitest";
import { accountEmail, demoRoleFor, isStaffId, normalizeAccountId } from "@/lib/accounts";
import { getReply, mentionsOtherCustomer } from "@/lib/chat";

describe("account IDs", () => {
  it("maps an ID to its internal sign-in address", () => {
    expect(accountEmail(" cu-00435 ")).toBe("cu-00435@demo.ghaf.test");
    expect(normalizeAccountId("so-01")).toBe("SO-01");
  });
  it("gives the fixed demo IDs their roles and nothing else", () => {
    expect(demoRoleFor("CU-00442")).toBe("customer");
    expect(demoRoleFor("CU-09001")).toBe("customer");
    expect(demoRoleFor("SO-01")).toBe("service_officer");
    expect(demoRoleFor("CO-01")).toBe("compliance_officer");
    expect(demoRoleFor("SCO-01")).toBe("senior_compliance_officer");
    expect(demoRoleFor("CU-09002")).toBeNull();
    expect(demoRoleFor("SO-02")).toBeNull();
  });
  it("tells staff IDs from customer IDs", () => {
    expect(isStaffId("SCO-01")).toBe(true);
    expect(isStaffId("CU-00435")).toBe(false);
  });
});

describe("Sanad only helps with the signed-in customer's own application", () => {
  const ctx = { lang: "en" as const, toSend: 3, sent: 0, held: 4, ownId: "CU-00435", ownBusiness: "Desert Cedar Logistics LLC" };
  it("declines another customer ID", () => {
    expect(getReply("free_text", "What about CU-00442?", ctx)).toBe("I can only help with your own application.");
  });
  it("declines another company", () => {
    expect(mentionsOtherCustomer("Can you check Gulf Horizon Engineering LLC?", ctx.ownId, ctx.ownBusiness)).toBe(true);
  });
  it("still answers about the customer's own ID and company", () => {
    expect(mentionsOtherCustomer("Status for CU-00435", ctx.ownId, ctx.ownBusiness)).toBe(false);
    expect(mentionsOtherCustomer("Is Desert Cedar Logistics LLC done?", ctx.ownId, ctx.ownBusiness)).toBe(false);
  });
});
