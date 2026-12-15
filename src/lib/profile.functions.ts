import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { customerIdSchema } from "./accounts";
import { maskLast4, profileComplete, profileUnlocked, sectionSchemas, SECTIONS, type Profile } from "./checklist";

export interface ProfileView { profile: Profile | null; unlocked: boolean; complete: boolean; countries: { code: string; name: string }[] }

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<ProfileView> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { loadProfile } = await import("./review.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [row, { data: countries }] = await Promise.all([
      loadProfile(data.customerId),
      supabaseAdmin.from("eligibility_countries").select("code, country").order("country"),
    ]);
    let profile: Profile | null = null;
    if (row) { const { checklist_snapshot: _s, ...rest } = row; profile = rest; }
    return { profile, unlocked: profileUnlocked(profile), complete: !!profile && profileComplete(profile),
      countries: (countries ?? []).map((c) => ({ code: c.code, name: c.country })) };
  });

const saveSchema = z.discriminatedUnion("section", [
  z.object({ customerId: customerIdSchema, section: z.literal("A"), values: sectionSchemas.A }).strict(),
  z.object({ customerId: customerIdSchema, section: z.literal("B"), values: sectionSchemas.B }).strict(),
  z.object({ customerId: customerIdSchema, section: z.literal("C"), values: sectionSchemas.C }).strict(),
  z.object({ customerId: customerIdSchema, section: z.literal("D"), values: sectionSchemas.D }).strict(),
  z.object({ customerId: customerIdSchema, section: z.literal("E"), values: sectionSchemas.E }).strict(),
]);

/** Saves one section with the customer's own client (row rules apply), then rebuilds the checklist when complete. */
export const saveProfileSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => saveSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ unlocked: boolean }> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { loadProfile, evaluateProfile, applyEligibility } = await import("./review.server");
    const before = await loadProfile(data.customerId);
    const values: Record<string, unknown> = { ...data.values };
    if (data.section === "B" && !data.values.owned_outside_uae) values["owner_countries"] = [];
    if (data.section === "C" && !data.values.holds_financial_licence) Object.assign(values, { regulator: null, licence_types: [], licence_number: null });
    const sections = [...new Set([...(before?.sections_saved ?? []), data.section])].sort();
    const now = new Date().toISOString();
    const merged = { ...(before ?? {}), ...values, customer_id: data.customerId, sections_saved: sections } as Profile;
    const complete = SECTIONS.every((s) => sections.includes(s)) && profileComplete(merged);
    const patch = { ...values, sections_saved: sections, updated_at: now, ...(complete ? { completed_at: before?.completed_at ?? now, confirmed_at: now } : {}) };
    const { error } = before
      ? await context.supabase.from("customer_profiles").update(patch).eq("customer_id", data.customerId)
      : await context.supabase.from("customer_profiles").insert({ customer_id: data.customerId, ...patch });
    if (error) { console.error("profile save failed", error.code); throw new Error("Could not save this section. Please try again."); }
    if (complete) await applyEligibility(data.customerId, await evaluateProfile(merged), before?.checklist_snapshot ?? null);
    return { unlocked: complete };
  });

export const confirmProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ unlocked: boolean }> => {
    const { requireCustomer } = await import("./viewer.server");
    await requireCustomer(context, data.customerId);
    const { loadProfile, evaluateProfile, applyEligibility } = await import("./review.server");
    const profile = await loadProfile(data.customerId);
    if (!profile || !profileComplete(profile)) throw new Error("Please complete every section first.");
    const now = new Date().toISOString();
    const { error } = await context.supabase.from("customer_profiles")
      .update({ confirmed_at: now, updated_at: now, sections_saved: [...SECTIONS] }).eq("customer_id", data.customerId);
    if (error) throw new Error("Could not confirm your details. Please try again.");
    await applyEligibility(data.customerId, await evaluateProfile(profile), profile.checklist_snapshot);
    return { unlocked: true };
  });

export interface StaffProfileView { profile: (Omit<Profile, "trade_licence_number" | "licence_number"> & { trade_licence_last4: string; licence_last4: string }) | null; countryNames: Record<string, string> }

/** Staff read-only view: licence numbers leave the server masked to the last 4 characters. */
export const getCustomerProfileForStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<StaffProfileView> => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { loadProfile } = await import("./review.server");
    const row = await loadProfile(data.customerId);
    if (!row) return { profile: null, countryNames: {} };
    const { checklist_snapshot: _s, trade_licence_number, licence_number, ...rest } = row;
    const codes = [...new Set([row.country_incorporated, ...row.owner_countries].filter((c): c is string => !!c))];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: names } = codes.length ? await supabaseAdmin.from("eligibility_countries").select("code, country").in("code", codes) : { data: [] };
    const countryNames = Object.fromEntries((names ?? []).map((c) => [c.code, c.country]));
    return { profile: { ...rest, trade_licence_last4: maskLast4(trade_licence_number), licence_last4: maskLast4(licence_number) }, countryNames };
  });

export const listCustomersForStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<string[]> => {
    const { requireStaff } = await import("./viewer.server");
    await requireStaff(context);
    const { data } = await context.supabase.from("customer_profiles").select("customer_id").order("customer_id");
    const { REVIEW_CUSTOMER_IDS } = await import("./review");
    return [...new Set([...REVIEW_CUSTOMER_IDS, ...(data ?? []).map((r) => r.customer_id)])].sort();
  });
