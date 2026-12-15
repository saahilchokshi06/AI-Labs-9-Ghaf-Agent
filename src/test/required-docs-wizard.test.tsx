import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RequiredDocsWizard } from "@/components/ghaf/RequiredDocsWizard";
import type { PublicRule } from "@/lib/required-docs";

// The 15 rows of _required_documents_rules_Doc07.csv (Doc07 s3).
const RULES: PublicRule[] = [
  ["TL", "Trade license or certificate of incorporation", "Not expired, with 30 days or more before it expires", "No limit"],
  ["MOA", "Memorandum and articles of association", "The latest version with all amendments", "No limit"],
  ["SHR", "Register of shareholders or ownership chart", "Shows every owner of 25% or more", "12 months"],
  ["RES", "Board resolution or power of attorney for the account", "Signed, and names each person who may operate the account", "12 months"],
  ["ADR", "Proof of business address: tenancy contract or utility bill", "A tenancy contract must be in force", "3 months for a utility bill"],
  ["BNK", "Bank statements for six months", "All pages of each month", "2 months"],
  ["IDO", "Passport or Emirates ID of each owner of 25% or more", "Not expired", "No limit"],
  ["IDS", "Passport or Emirates ID of each person who may operate the account", "Not expired", "No limit"],
  ["CGS", "Certificate of good standing", "Issued by the company register", "6 months"],
  ["LIC", "License from the financial regulator", "Not expired", "No limit"],
  ["AML", "Anti-money laundering policy", "Approved by the firm's board", "24 months"],
  ["FIN", "Audited financial statements", "Signed by the auditor", "18 months"],
  ["FOD", "Offering document of the fund", "The latest version", "No limit"],
  ["FML", "License of the fund manager", "Not expired", "No limit"],
  ["SOF", "Statement of the source of funds, with the main customers and suppliers", "Signed by an owner or director", "6 months"],
].map(([code, name, validRule, issuedWithin]) => ({ code: code!, name: name!, validRule: validRule!, issuedWithin: issuedWithin! }));

const codes = () => screen.getAllByRole("listitem").map((li) => li.querySelector("span")?.textContent);

describe("RequiredDocsWizard (Doc07 s3)", () => {
  it("starts with the 7 documents for every business plus bank statements", () => {
    render(<RequiredDocsWizard rules={RULES} lang="en" />);
    expect(screen.getByText("8 documents to send")).toBeTruthy();
    expect(codes()).toEqual(["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS", "BNK"]);
  });

  it("adds good standing, licensed-firm documents and source of funds", () => {
    render(<RequiredDocsWizard rules={RULES} lang="en" />);
    fireEvent.click(screen.getByRole("radio", { name: "Outside the UAE" }));
    fireEvent.click(screen.getByRole("radio", { name: "Licensed payment or financial firm" }));
    fireEvent.change(screen.getByLabelText("Does your business work in any of these areas?"), { target: { value: "Licensed payment and stored value firms" } });
    expect(screen.getByText("13 documents to send")).toBeTruthy();
    expect(codes()).toEqual(["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS", "BNK", "CGS", "LIC", "AML", "FIN", "SOF"]);
  });

  it("lists FIN once for a fund and drops bank statements when there is no account", () => {
    render(<RequiredDocsWizard rules={RULES} lang="en" />);
    fireEvent.click(screen.getByRole("radio", { name: "Investment fund or asset manager" }));
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    expect(codes()).toEqual(["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS", "FIN", "FOD", "FML"]);
  });

  it("never says whether Ghaf can take the business", () => {
    render(<RequiredDocsWizard rules={RULES} lang="en" />);
    expect(screen.getByText(/A compliance officer decides/)).toBeTruthy();
    expect(screen.queryByText(/approved|accepted|rejected|refused/i)).toBeNull();
  });
});
