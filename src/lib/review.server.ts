import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { eligibilitySnapshot, evaluateEligibility, profileUnlocked, type Eligibility, type Profile } from "./checklist";
import type { ReviewRow } from "./review";
import { mergeExtraCodes } from "./document-setup";
import { latestPerSlot } from "./documents";
import { liveSetupRules, liveExtraRequests } from "./document-setup.server";

const PROFILE_COLUMNS = "customer_id, full_name, position, work_email, preferred_language, mobile, legal_name, trading_name, trade_licence_number, country_incorporated, business_type, year_established, employees_band, owned_outside_uae, owner_countries, holds_financial_licence, regulator, licence_types, licence_number, sectors, sanctioned_links, holds_bank_account, owners_25pct, account_operators, sections_saved, completed_at, confirmed_at";

export async function loadProfile(customerId: string): Promise<(Profile & { checklist_snapshot: string | null }) | null> {
  const { data, error } = await supabaseAdmin.from("customer_profiles").select(`${PROFILE_COLUMNS}, checklist_snapshot`).eq("customer_id", customerId).maybeSingle();
  if (error) throw new Error("Could not load the profile.");
  return data as (Profile & { checklist_snapshot: string | null }) | null;
}

export async function evaluateProfile(profile: Profile): Promise<Eligibility> {
  const [{ data: countries, error: cErr }, { data: industries, error: iErr }] = await Promise.all([
    supabaseAdmin.from("eligibility_countries").select("code, group"),
    supabaseAdmin.from("eligibility_industries").select("industry, status"),
  ]);
  if (cErr || iErr || !countries?.length || !industries?.length) throw new Error("Could not load the eligibility lists.");
  return evaluateEligibility(profile, new Map(countries.map((c) => [c.code, c.group])), new Map(industries.map((i) => [i.industry, i.status])));
}

/** inReview: Ghaf has a periodic review open for this customer (any periodic_review row); otherwise this is a new application. */
export interface CustomerReview { unlocked: boolean; referral: boolean; inReview: boolean; rows: ReviewRow[] }

/** Please send / We already hold, from the profile checklist minus documents Ghaf holds that are still valid (Doc07 s3, s6). */
export async function buildCustomerReview(customerId: string): Promise<CustomerReview> {
  const profile = await loadProfile(customerId);
  if (!profileUnlocked(profile) || !profile) return { unlocked: false, referral: false, inReview: false, rows: [] };
  const eligibility = await evaluateProfile(profile);
  const { count: reviewCount } = await supabaseAdmin.from("periodic_review").select("customer_id", { count: "exact", head: true }).eq("customer_id", customerId);
  const inReview = (reviewCount ?? 0) > 0;
  if (eligibility.kind === "referral") return { unlocked: true, referral: true, inReview, rows: [] };
  const requests = await liveExtraRequests(customerId);
  const items = mergeExtraCodes(eligibility.items.map(i => i.code), requests, new Set()).map(code => eligibility.items.find(i => i.code === code) ?? { code, count: 1 });
  const codes = items.map((i) => i.code);
  const [{ data: held, error }, { data: rules, error: rErr }] = await Promise.all([
    supabaseAdmin.from("periodic_review")
      .select("document_code, document_type, ghaf_holds_document, held_still_valid_and_current_at_review, why_not_valid_or_current")
      .eq("customer_id", customerId).in("document_code", codes),
    liveSetupRules().then(data => ({ data, error: null })),
  ]);
  if (error || rErr) throw new Error("Could not load your review.");
  const { data: uploads, error: uErr } = await supabaseAdmin.from("document_uploads").select("document_code, slot, uploaded_at, submission_key").eq("customer_id", customerId).order("uploaded_at", { ascending: false }).limit(500);
  if (uErr) throw new Error("Could not load document versions.");
  const latest = latestPerSlot(uploads ?? []);
  const keys = [...latest.values()].flatMap(u => u.submission_key ? [u.submission_key] : []);
  const { data: checks, error: cErr } = keys.length ? await supabaseAdmin.from("document_check_log").select("submission_key, outcome, rule_snapshot").in("submission_key", keys) : { data: [], error: null };
  if (cErr) throw new Error("Could not load document checks.");
  const checkBy = new Map((checks ?? []).map(c => [c.submission_key, c]));
  const { data: imported, error: importErr } = await supabaseAdmin.from("document_rules").select("document_code, valid_rule, issued_within").in("document_code", codes);
  if (importErr) throw new Error("Could not load original rules.");
  const importedBy = new Map((imported ?? []).map(r => [r.document_code, r]));
  const byCode = new Map((held ?? []).map((r) => [r.document_code, r]));
  const ruleBy = new Map((rules ?? []).map((r) => [r.document_code, r]));
  const rows: ReviewRow[] = items.map((item) => {
    const prior = byCode.get(item.code);
    let rule = ruleBy.get(item.code);
    const reused = prior?.ghaf_holds_document === "Yes" && prior?.held_still_valid_and_current_at_review === "Yes";
    const slotChecks = Array.from({ length: Math.max(1, item.count) }, (_, i) => {
      const key = latest.get(`${item.code}:${i + 1}`)?.submission_key;
      return key ? checkBy.get(key) : undefined;
    });
    const alreadySent = slotChecks.every(c => c?.outcome === "passed");
    const snapshot = alreadySent ? slotChecks[0]?.rule_snapshot as { valid_rule: string | null; issued_within: string | null } | null : null;
    const old = importedBy.get(item.code);
    if ((reused || alreadySent) && rule && old) {
      const { rule_en: _en, rule_ar: _ar, ...unchanged } = rule;
      rule = { ...unchanged, ...(snapshot ?? old) };
    }
    const request = reused ? undefined : requests.find(r => r.documentCode === item.code);
    return {
      document_code: item.code,
      document_type: prior?.document_type ?? rule?.document_type ?? item.code,
      ghaf_holds_document: prior?.ghaf_holds_document ?? "No",
      held_still_valid_and_current_at_review: prior?.held_still_valid_and_current_at_review ?? "No",
      why_not_valid_or_current: prior?.why_not_valid_or_current ?? (prior ? null : "Needed for your business (Doc07 s3)"),
      rule: rule ? { valid_rule: rule.valid_rule, issued_within: rule.issued_within } : null,
      slots: item.count,
      ...(request ? { extraRequest: request } : {}),
      ...(rule?.rule_en ? { ruleTextEn: rule.rule_en } : {}),
      ...(rule?.rule_ar ? { ruleTextAr: rule.rule_ar } : {}),
    };
  });
  return { unlocked: true, referral: false, inReview, rows };
}

/** After a profile save: open eligibility tickets once, and note checklist changes in ticket History. */
export async function applyEligibility(customerId: string, eligibility: Eligibility, previous: string | null): Promise<void> {
  const snapshot = eligibilitySnapshot(eligibility);
  if (eligibility.kind === "referral") {
    await supabaseAdmin.rpc("open_eligibility_ticket", { p_customer: customerId, p_status: "awaiting_compliance",
      p_detail: `Doc07 s2.2, s2.3: no checklist given (${eligibility.reasons.join(", ")}); compliance officer to contact the customer` });
  } else if (eligibility.higherRisk) {
    await supabaseAdmin.rpc("open_eligibility_ticket", { p_customer: customerId, p_status: "awaiting_senior",
      p_detail: "Doc07 s2.3: higher-risk industry; a senior compliance officer approves" });
  }
  if (previous !== null && previous !== snapshot) {
    await supabaseAdmin.rpc("record_checklist_change", { p_customer: customerId, p_detail: `Checklist rebuilt from profile: ${previous} → ${snapshot}` });
  }
  await supabaseAdmin.from("customer_profiles").update({ checklist_snapshot: snapshot }).eq("customer_id", customerId);
}
