import { z } from 'zod';
import { ISSUE_OPTIONS, VALID_RULE_OPTIONS } from './document-setup';
import { requirements } from './document-check';
import { AUDIENCE_CATEGORIES, inCategory, type DirectoryCustomer } from './customer-directory';
import { customerIdSchema } from './accounts';
import type { StaffRole } from './staff';

// ---------- Document types (master data) ----------

/** Only a senior compliance officer adds a document type. It goes live at once, with a short undo window. */
export const canAddDocumentType = (role: string) => role === 'senior_compliance_officer';
/** Compliance officers and senior compliance officers open Master data; service officers do not. */
export const canOpenMasterData = (role: string) => role === 'compliance_officer' || role === 'senior_compliance_officer';
export const UNDO_MINUTES = 5;

const customerText = z
  .string()
  .trim()
  .min(10)
  .max(600)
  .refine((s) => !/\b(accepted|approved|rejected|refused)\b/i.test(s), 'Use service-only customer text.');

export const audienceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('all') }).strict(),
  z.object({ kind: z.literal('categories'), categories: z.array(z.enum(AUDIENCE_CATEGORIES)).min(1).max(AUDIENCE_CATEGORIES.length) }).strict(),
  z.object({ kind: z.literal('customers'), ids: z.array(customerIdSchema).min(1).max(500) }).strict(),
]);
export type Audience = z.infer<typeof audienceSchema>;

export const newDocumentTypeSchema = z
  .object({
    code: z.string().regex(/^[A-Z]{2,3}$/),
    name: z.string().trim().min(3).max(120),
    whyEn: customerText,
    whyAr: customerText,
    source: z.string().trim().min(3).max(200),
    validRule: z.enum(VALID_RULE_OPTIONS),
    issuedWithin: z.enum(ISSUE_OPTIONS),
    audience: audienceSchema,
  })
  .strict()
  .refine(
    (v) => requirements({ valid_rule: v.validRule, issued_within: v.issuedWithin }, { confirmations: {} }).supported,
    'Choose a rule the upload check supports.',
  );
export type NewDocumentType = z.infer<typeof newDocumentTypeSchema>;

/** A short code from the name's initials, unused so far: "Economic substance report" -> ESR. */
export function suggestCode(name: string, taken: Set<string>): string {
  const words = name.toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((w) => w && !['OF', 'THE', 'AND', 'FOR', 'A', 'AN'].includes(w));
  const letters = words.map((w) => w[0]).join('');
  const base = (letters.length >= 2 ? letters : (words[0] ?? 'DOC').slice(0, 3)).slice(0, 3).padEnd(2, 'X');
  if (!taken.has(base)) return base;
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const alt = `${base.slice(0, 2)}${c}`;
    if (!taken.has(alt)) return alt;
  }
  return base;
}

/** Customers who will be asked: everyone in periodic review whose review is not closed, narrowed by the audience. */
export function audienceIds(rows: DirectoryCustomer[], audience: Audience): string[] {
  const open = rows.filter((r) => !r.closed);
  if (audience.kind === 'all') return open.map((r) => r.customerId);
  if (audience.kind === 'customers') {
    const want = new Set(audience.ids);
    return open.filter((r) => want.has(r.customerId)).map((r) => r.customerId);
  }
  return open.filter((r) => audience.categories.some((c) => inCategory(r, c))).map((r) => r.customerId);
}

export function audienceLabel(audience: Audience, labels: Record<string, string>, all: string, chosen: (n: number) => string): string {
  if (audience.kind === 'all') return all;
  if (audience.kind === 'customers') return chosen(audience.ids.length);
  return audience.categories.map((c) => labels[c] ?? c).join(', ');
}

// ---------- Team (staff user IDs) ----------

/** Only a senior compliance officer creates user IDs, and only for service officers and compliance officers. */
export const canManageTeam = (role: string) => role === 'senior_compliance_officer';
export const CREATABLE_ROLES = ['service_officer', 'compliance_officer'] as const satisfies readonly StaffRole[];

export const newStaffSchema = z.object({ role: z.enum(CREATABLE_ROLES) }).strict();

/** The next free ID for a role: SO-02 after SO-01, CO-03 after CO-02. */
export function nextStaffId(existing: string[], role: (typeof CREATABLE_ROLES)[number]): string {
  const prefix = role === 'service_officer' ? 'SO' : 'CO';
  const used = existing.filter((id) => id.startsWith(`${prefix}-`)).map((id) => Number(id.slice(prefix.length + 1))).filter(Number.isFinite);
  const n = (used.length ? Math.max(...used) : 0) + 1;
  if (n > 99) throw new Error('No free user IDs left for this role.');
  return `${prefix}-${String(n).padStart(2, '0')}`;
}
