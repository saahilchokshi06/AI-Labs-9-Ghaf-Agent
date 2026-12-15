/** Doc07 s3: which documents each kind of business sends. Names and rules come from document_rules. */
export type RequirementGroup = "all" | "bank" | "outside_uae" | "licensed" | "fund" | "higher_risk";

export const REQUIREMENT_GROUPS: { group: RequirementGroup; codes: string[] }[] = [
  { group: "all", codes: ["TL", "MOA", "SHR", "RES", "ADR", "IDO", "IDS"] },
  { group: "bank", codes: ["BNK"] },
  { group: "outside_uae", codes: ["CGS"] },
  { group: "licensed", codes: ["LIC", "AML", "FIN"] },
  { group: "fund", codes: ["FIN", "FOD", "FML"] },
  { group: "higher_risk", codes: ["SOF"] },
];

export const ALL_REQUIRED_CODES = [...new Set(REQUIREMENT_GROUPS.flatMap((g) => g.codes))];

export interface PublicRule { code: string; name: string; validRule: string; issuedWithin: string }

export function groupRules(rules: PublicRule[]): { group: RequirementGroup; rules: PublicRule[] }[] {
  const by = new Map(rules.map((r) => [r.code, r]));
  return REQUIREMENT_GROUPS.map((g) => ({ group: g.group, rules: g.codes.map((c) => by.get(c)).filter((r): r is PublicRule => !!r) }));
}
