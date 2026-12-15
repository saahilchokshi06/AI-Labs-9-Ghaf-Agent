import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accountEmail, demoRoleFor, normalizeAccountId, type Viewer } from "./accounts";

export const getMyAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Viewer | null> => {
    const { resolveViewer } = await import("./viewer.server");
    return resolveViewer(context);
  });

/** Remembers the signed-in user's screen language on their own account. */
export const setMyLanguage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lang: z.enum(["en", "ar"]) }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("account_links").update({ ui_language: data.lang }).eq("user_id", context.userId);
    if (error) throw new Error("Could not save your language.");
    return { ok: true };
  });

const DEMO_PASSWORD = "demo123";

/** Makes sure a fixed demo account exists before sign-in. No-op for any other ID; never changes an existing account. */
export const ensureDemoAccount = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().max(20) }).strict().parse(d))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const id = normalizeAccountId(data.id);
    const role = demoRoleFor(id);
    if (!role) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin.from("account_links").select("user_id").eq("account_id", id).maybeSingle();
    if (existing) return { ok: true };
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({ email: accountEmail(id), password: DEMO_PASSWORD, email_confirm: true });
    if (error || !created.user) {
      console.error("demo account create failed", error?.message);
      return { ok: true };
    }
    const userId = created.user.id;
    await supabaseAdmin.from("account_links").insert({ user_id: userId, account_id: id });
    await supabaseAdmin.from("user_roles").insert({ user_id: userId, role });
    if (role === "customer") await supabaseAdmin.from("business_profiles").insert({ user_id: userId, customer_id: id });
    return { ok: true };
  });

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  workEmail: z.email().max(200),
  password: z.string().min(8).max(72),
}).strict();

/** New customer sign-up: the server issues the next free ID (CU-09002, CU-09003, …). */
export const registerCustomer = createServerFn({ method: "POST" })
  .inputValidator((d) => registerSchema.parse(d))
  .handler(async ({ data }): Promise<{ customerId: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: nextId, error: idError } = await supabaseAdmin.rpc("next_customer_id");
    if (idError || typeof nextId !== "string") throw new Error("Could not create your account. Please try again.");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({ email: accountEmail(nextId), password: data.password, email_confirm: true });
    if (error || !created.user) throw new Error("Could not create your account. Please try again.");
    const userId = created.user.id;
    const [{ error: lErr }, { error: rErr }] = await Promise.all([
      supabaseAdmin.from("account_links").insert({ user_id: userId, account_id: nextId }),
      supabaseAdmin.from("user_roles").insert({ user_id: userId, role: "customer" }),
    ]);
    if (lErr || rErr) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error("Could not create your account. Please try again.");
    }
    const { error: businessError } = await supabaseAdmin.from("business_profiles").insert({ user_id: userId, customer_id: nextId });
    if (businessError) throw new Error("Could not link your business. Please try again.");
    const { savePendingProfile } = await import("./profile.server");
    await savePendingProfile(nextId, { full_name: data.fullName, work_email: data.workEmail });
    return { customerId: nextId };
  });
