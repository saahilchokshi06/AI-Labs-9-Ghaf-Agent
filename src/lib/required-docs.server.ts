import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ALL_REQUIRED_CODES, type PublicRule } from "./required-docs";

/** Public read: only the rule columns of document_rules, never customer data. */
export async function readPublicRules(): Promise<PublicRule[]> {
  const { data, error } = await supabaseAdmin
    .from("document_rules")
    .select("document_code, document_type, valid_rule, issued_within")
    .in("document_code", ALL_REQUIRED_CODES);
  if (error) { console.error("readPublicRules", error.message); throw new Error("Rules unavailable."); }
  return (data ?? []).map((r) => ({ code: r.document_code, name: r.document_type ?? "", validRule: r.valid_rule ?? "", issuedWithin: r.issued_within ?? "" }));
}
