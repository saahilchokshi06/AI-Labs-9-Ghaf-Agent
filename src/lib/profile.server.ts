import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Sign-up stores name and work email in the customer's own profile only (owner decision; see memory). */
export async function savePendingProfile(customerId: string, fields: { full_name: string; work_email: string }): Promise<void> {
  const { error } = await supabaseAdmin.from("customer_profiles").insert({ customer_id: customerId, ...fields });
  if (error) console.error("profile create failed", error.code);
}
