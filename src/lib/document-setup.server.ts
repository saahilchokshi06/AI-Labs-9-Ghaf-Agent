import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SetupRule, ExtraRequest } from "./document-setup";
/** Database time selects the effective version; pending and undone changes never leave this reader. */
export async function liveSetupRules(): Promise<SetupRule[]> {
  const { error: auditError } = await supabaseAdmin.rpc("record_live_document_setup");
  if (auditError) throw new Error("Could not record live document setup.");
  const { data, error } = await supabaseAdmin.rpc("get_live_document_setup_rules");
  if (error) throw new Error("Could not load document rules.");
  return (data ?? []) as unknown as SetupRule[];
}
/** Customer scope is verified by the calling server function before this privileged reader. */
export async function liveExtraRequests(customerId: string): Promise<ExtraRequest[]> {
  const { data, error } = await supabaseAdmin.rpc("get_live_customer_document_requests", {
    p_customer: customerId,
  });
  if (error) throw new Error("Could not load document requests.");
  return (data ?? []) as unknown as ExtraRequest[];
}
