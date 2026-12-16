// Pure rules: the profile decides the document checklist (Doc07 s2.2, s2.3, s3). No dates, no AI.
import { z } from "zod";

export const BUSINESS_TYPES = [
  "Trading or services company",
  "Technology or online commerce company",
  "Licensed payment or financial firm",
  "Investment fund or asset manager",
  "Other",
] as const;
export const EMPLOYEE_BANDS = ["1-9", "10-49", "50-249", "250+"] as const;
/** Doc07 s2.4 accepted regulators, plus a Group A country regulator. */
export const REGULATORS = ["Central Bank of the UAE", "Securities and Commodities Authority", "Dubai Financial Services Authority",
  "Financial Services Regulatory Authority (ADGM)", "Virtual Assets Regulatory Authority", "Regulator in a Group A country", "Other"] as const;
export const LICENCE_TYPES = ["payment_services", "stored_value", "money_exchange", "virtual_assets", "investment_brokerage", "asset_management", "crowdfunding_lending", "other"] as const;

/** Doc08 6.1 tick list. `licensed`/`unlicensed` name the eligibility_industries row each box maps to. */
export const SECTORS = {
  money_exchange: { licensed: "Licensed money exchange and remittance firms", unlicensed: "Money exchange, remittance or payment services without a license" },
  virtual_assets: { licensed: "Licensed virtual asset firms", unlicensed: "Virtual asset services without a license" },
  gold: { licensed: "Dealers in gold, precious metals and precious stones", unlicensed: "Dealers in gold, precious metals and precious stones" },
  real_estate: { licensed: "Real estate brokers and developers", unlicensed: "Real estate brokers and developers" },
  gambling: { licensed: "Gambling, betting and lotteries", unlicensed: "Gambling, betting and lotteries" },
  weapons: { licensed: "Weapons, ammunition and military equipment", unlicensed: "Weapons, ammunition and military equipment" },
  tobacco: { licensed: "Tobacco and vaping products", unlicensed: "Tobacco and vaping products" },
  used_vehicles: { licensed: "Used vehicle dealers", unlicensed: "Used vehicle dealers" },
  charities: { licensed: "Licensed charities and non-profit organizations", unlicensed: "Charities and fundraising without a license" },
  legal_accounting: { licensed: "Legal, accounting and company formation services", unlicensed: "Legal, accounting and company formation services" },
  adult: { licensed: "Adult entertainment", unlicensed: "Adult entertainment" },
} as const;
/** Doc08 5.3: an office, owner, customer or supplier in any of these sends the profile to a compliance officer. */
export const SANCTIONED_LINK_KEYS = ["AF", "CU", "IR", "LY", "MM", "KP", "SO", "SS", "SD", "SY", "YE", "none"] as const;
export type SectorKey = keyof typeof SECTORS;
export const SECTOR_KEYS = [...(Object.keys(SECTORS) as SectorKey[]), "none"] as const;

export interface Profile {
  customer_id: string;
  full_name: string | null; position: string | null; work_email: string | null; preferred_language: string | null; mobile: string | null;
  legal_name: string | null; trading_name: string | null; trade_licence_number: string | null; country_incorporated: string | null;
  business_type: string | null; year_established: number | null; employees_band: string | null; owned_outside_uae: boolean | null; owner_countries: string[];
  holds_financial_licence: boolean | null; regulator: string | null; licence_types: string[]; licence_number: string | null;
  sectors: string[]; sanctioned_links: string[];
  holds_bank_account: boolean | null; owners_25pct: number | null; account_operators: number | null;
  sections_saved: string[]; completed_at: string | null; confirmed_at: string | null;
}

export const SECTIONS = ["A", "B", "C", "D", "E"] as const;
export type SectionKey = (typeof SECTIONS)[number];

const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable();
export const sectionSchemas = {
  A: z.object({ full_name: text(120), position: text(80), work_email: z.email().max(200), preferred_language: z.enum(["en", "ar"]), mobile: optText(30) }).strict(),
  B: z.object({
    legal_name: text(200), trading_name: optText(200), trade_licence_number: text(40), country_incorporated: z.string().regex(/^[A-Z]{2}$/),
    business_type: z.enum(BUSINESS_TYPES), year_established: z.number().int().min(1900).max(2100), employees_band: z.enum(EMPLOYEE_BANDS),
    owned_outside_uae: z.boolean(), owner_countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(20),
  }).strict().refine((v) => !v.owned_outside_uae || v.owner_countries.length > 0, { message: "Pick at least one country", path: ["owner_countries"] }),
  C: z.object({ holds_financial_licence: z.boolean(), regulator: optText(120), licence_types: z.array(z.enum(LICENCE_TYPES)).max(8), licence_number: optText(40) }).strict()
    .refine((v) => !v.holds_financial_licence || (!!v.regulator && v.licence_types.length > 0 && !!v.licence_number), { message: "Complete the licence details" }),
  D: z.object({ sectors: z.array(z.enum(SECTOR_KEYS)).min(1).max(12), sanctioned_links: z.array(z.enum(SANCTIONED_LINK_KEYS)).min(1).max(12) }).strict()
    .refine((v) => !(v.sectors.includes("none") && v.sectors.length > 1), { message: "None of these cannot be ticked with others" })
    .refine((v) => !(v.sanctioned_links.includes("none") && v.sanctioned_links.length > 1), { message: "None of these cannot be ticked with others", path: ["sanctioned_links"] }),
  E: z.object({ holds_bank_account: z.boolean(), owners_25pct: z.number().int().min(0).max(20), account_operators: z.number().int().min(1).max(20) }).strict(),
} as const;

/** A section counts as done when its saved values pass its own rules. */
export function sectionComplete(p: Profile, s: SectionKey): boolean {
  const pick = (keys: (keyof Profile)[]) => Object.fromEntries(keys.map((k) => [k, p[k] ?? (k === "owner_countries" || k === "licence_types" || k === "sanctioned_links" ? [] : k === "mobile" || k === "trading_name" || k === "regulator" || k === "licence_number" ? null : undefined)]));
  const keys: Record<SectionKey, (keyof Profile)[]> = {
    A: ["full_name", "position", "work_email", "preferred_language", "mobile"],
    B: ["legal_name", "trading_name", "trade_licence_number", "country_incorporated", "business_type", "year_established", "employees_band", "owned_outside_uae", "owner_countries"],
    C: ["holds_financial_licence", "regulator", "licence_types", "licence_number"],
    D: ["sectors", "sanctioned_links"],
    E: ["holds_bank_account", "owners_25pct", "account_operators"],
  };
  return sectionSchemas[s].safeParse(pick(keys[s])).success;
}
export function profileComplete(p: Profile): boolean {
  return SECTIONS.every((s) => sectionComplete(p, s));
}
/** The rest of the app opens only after the customer saved or confirmed their own details. */
export function profileUnlocked(p: Profile | null): boolean {
  return !!p && !!p.confirmed_at && profileComplete(p);
}

export type ReferralReason = "country" | "owner_country" | "industry" | "industry_not_listed" | "sanctioned_link";
export interface ChecklistItem { code: string; count: number }
export type Eligibility =
  | { kind: "referral"; reasons: ReferralReason[] }
  | { kind: "checklist"; items: ChecklistItem[]; higherRisk: boolean };

/** Industries a profile falls under, from its business type and ticked sectors. */
export function profileIndustries(p: Profile): string[] {
  const licensed = p.holds_financial_licence === true;
  const out: string[] = [];
  if (p.business_type === "Licensed payment or financial firm") out.push(licensed ? "Licensed payment and stored value firms" : "Money exchange, remittance or payment services without a license");
  if (p.business_type === "Investment fund or asset manager") out.push("Investment funds");
  // A ticked sector we have no industry for keeps its own name, so it is never dropped without a word.
  for (const s of p.sectors) if (s !== "none") out.push(Object.hasOwn(SECTORS, s) ? SECTORS[s as SectorKey][licensed ? "licensed" : "unlicensed"] : s);
  return [...new Set(out)];
}

export function evaluateEligibility(p: Profile, countryGroups: ReadonlyMap<string, string>, industryStatus: ReadonlyMap<string, string>): Eligibility {
  const reasons: ReferralReason[] = [];
  // Doc07 s2.2: Ghaf opens accounts only for Group A; an unlisted country goes to a compliance officer. A UAE free zone is the UAE.
  if (countryGroups.get(p.country_incorporated ?? "") !== "A") reasons.push("country");
  if (p.owned_outside_uae && p.owner_countries.some((c) => { const g = countryGroups.get(c); return g === undefined || g === "D"; })) reasons.push("owner_country");
  const statuses = profileIndustries(p).map((i) => industryStatus.get(i));
  if (statuses.includes("Refused")) reasons.push("industry");
  // Every sector we ask about is in Appendix B. One without a status means our list is incomplete, so a person decides.
  // "None of these" stays on the standard conditions (Doc07 s2.3: an industry on neither list).
  if (statuses.includes(undefined)) reasons.push("industry_not_listed");
  if ((p.sanctioned_links ?? []).some((c) => c !== "none")) reasons.push("sanctioned_link");
  if (reasons.length) return { kind: "referral", reasons };
  const higherRisk = statuses.includes("Higher risk");
  const items: ChecklistItem[] = [];
  const add = (code: string, count = 1) => { if (count > 0 && !items.some((i) => i.code === code)) items.push({ code, count }); };
  ["TL", "MOA", "SHR", "RES", "ADR"].forEach((c) => add(c));
  add("IDO", p.owners_25pct ?? 0);
  add("IDS", p.account_operators ?? 0);
  if (p.holds_bank_account) add("BNK");
  if (p.country_incorporated !== "AE") add("CGS");
  if (p.business_type === "Licensed payment or financial firm") ["LIC", "AML", "FIN"].forEach((c) => add(c));
  if (p.business_type === "Investment fund or asset manager") ["FIN", "FOD", "FML"].forEach((c) => add(c));
  if (higherRisk) add("SOF");
  return { kind: "checklist", items, higherRisk };
}

export function eligibilitySnapshot(e: Eligibility): string {
  return e.kind === "referral" ? `referral:${e.reasons.join(",")}` : `checklist:${e.items.map((i) => (i.count > 1 ? `${i.code}x${i.count}` : i.code)).join(",")}${e.higherRisk ? "|higher-risk" : ""}`;
}

/** Last 4 characters only, everywhere outside the edit field. */
export function maskLast4(value: string | null | undefined): string {
  if (!value) return "";
  const v = value.trim();
  return v.length <= 4 ? v : `${"•".repeat(Math.min(v.length - 4, 6))}${v.slice(-4)}`;
}
