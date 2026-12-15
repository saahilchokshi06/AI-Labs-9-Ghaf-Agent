import { z } from "zod";

// Client-safe account rules. Users only ever see and type the ID; the email is internal.
export const DEMO_CUSTOMER_IDS = ["CU-00442", "CU-00435", "CU-01441", "CU-00436", "CU-09001"] as const;
export const STAFF_ACCOUNT_IDS = ["SO-01", "CO-01", "SCO-01"] as const;
export type AppRole = "customer" | "service_officer" | "compliance_officer" | "senior_compliance_officer";

export const customerIdSchema = z.string().regex(/^CU-\d{5}$/);
export const accountIdSchema = z.string().regex(/^(CU-\d{5}|SO-\d{2}|CO-\d{2}|SCO-\d{2})$/);

export function normalizeAccountId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}
export function accountEmail(id: string): string {
  return `${normalizeAccountId(id).toLowerCase()}@demo.ghaf.test`;
}
/** Role a fixed demo ID always carries. Self-registered customers are always "customer". */
export function demoRoleFor(id: string): AppRole | null {
  if ((DEMO_CUSTOMER_IDS as readonly string[]).includes(id)) return "customer";
  if (id === "SO-01") return "service_officer";
  if (id === "CO-01") return "compliance_officer";
  if (id === "SCO-01") return "senior_compliance_officer";
  return null;
}
export function isStaffRole(role: AppRole | null | undefined): boolean {
  return role === "service_officer" || role === "compliance_officer" || role === "senior_compliance_officer";
}
export function isStaffId(id: string): boolean {
  return /^(SO|CO|SCO)-\d{2}$/.test(id);
}

export interface Viewer { accountId: string; role: AppRole; uiLanguage?: "en" | "ar"; businessIds?: string[] }
