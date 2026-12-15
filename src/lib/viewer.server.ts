import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isStaffRole, type Viewer } from "./accounts";
import { canAccessBusiness } from './businesses';

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

/** Reads the signed-in caller's ID and role with their own client (RLS: own rows only). */
export async function resolveViewer(ctx: Ctx): Promise<Viewer | null> {
  const [{ data: link }, { data: roles }, { data: businesses, error: businessError }] = await Promise.all([
    ctx.supabase.from("account_links").select("account_id, ui_language").eq("user_id", ctx.userId).maybeSingle(),
    ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId),
    ctx.supabase.from("business_profiles").select("customer_id").eq("user_id", ctx.userId),
  ]);
  const role = roles?.[0]?.role;
  if (!link || !role || businessError) return null;
  const lang = link.ui_language;
  return { accountId: link.account_id, role, businessIds: (businesses ?? []).map(b => b.customer_id), ...(lang === "en" || lang === "ar" ? { uiLanguage: lang } : {}) };
}

/** Every requested business must be linked to the authenticated customer. */
export async function requireCustomer(ctx: Ctx, customerId: string): Promise<Viewer> {
  const viewer = await resolveViewer(ctx);
  if (!viewer || !canAccessBusiness(viewer, customerId)) throw new Error("Unauthorized");
  return viewer;
}

/** The caller must be a staff member; when actorId is given it must be the caller's own ID. */
export async function requireStaff(ctx: Ctx, actorId?: string): Promise<Viewer> {
  const viewer = await resolveViewer(ctx);
  if (!viewer || !isStaffRole(viewer.role) || (actorId !== undefined && viewer.accountId !== actorId)) throw new Error("Unauthorized");
  return viewer;
}
