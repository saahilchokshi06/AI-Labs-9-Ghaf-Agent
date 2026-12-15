import { z } from 'zod';

/** One row of the staff Customers list. Business facts only: never risk ratings, screening or officer notes. */
export interface DirectoryCustomer {
  customerId: string;
  name: string | null;
  businessType: string | null;
  country: string | null;
  licensedFirm: boolean;
  investmentFund: boolean;
  bankAccount: boolean;
  held: number;
  toSend: number;
  extraOpen: number;
  reviewDue: string | null;
  completedAt: string | null;
  closed: boolean;
  openTickets: number;
  officer: string | null;
}

export const AUDIENCE_CATEGORIES = ['outside_uae', 'licensed_firm', 'investment_fund', 'bank_account'] as const;
export type AudienceCategory = (typeof AUDIENCE_CATEGORIES)[number];

export const INVESTMENT_FUND_TYPE = 'Investment fund or asset manager';

export function inCategory(c: Pick<DirectoryCustomer, 'country' | 'licensedFirm' | 'investmentFund' | 'bankAccount'>, cat: AudienceCategory): boolean {
  if (cat === 'outside_uae') return Boolean(c.country) && c.country !== 'AE';
  if (cat === 'licensed_firm') return c.licensedFirm;
  if (cat === 'investment_fund') return c.investmentFund;
  return c.bankAccount;
}

export type ReviewState = 'closed' | 'overdue' | 'with_staff' | 'to_send' | 'up_to_date';

/** Where a customer's periodic review stands (Doc07 s6). `today` is a Dubai date, YYYY-MM-DD. */
export function reviewState(c: Pick<DirectoryCustomer, 'closed' | 'reviewDue' | 'completedAt' | 'toSend' | 'extraOpen'>, today: string): ReviewState {
  if (c.closed) return 'closed';
  const left = c.toSend + c.extraOpen;
  if (c.reviewDue && c.reviewDue < today && left > 0) return 'overdue';
  if (c.completedAt) return 'with_staff';
  if (left > 0) return 'to_send';
  return 'up_to_date';
}

/** Whole days from today to the review due date; negative when late; null when no date. */
export function daysUntil(dateIso: string | null, today: string): number | null {
  if (!dateIso) return null;
  return Math.round((Date.parse(`${dateIso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export const directoryFiltersSchema = z.object({
  q: z.string().max(80).default(''),
  type: z.string().max(80).default(''),
  category: z.enum(['', ...AUDIENCE_CATEGORIES]).default(''),
  state: z.enum(['', 'closed', 'overdue', 'with_staff', 'to_send', 'up_to_date']).default(''),
  docs: z.enum(['', 'none', 'some', 'many']).default(''),
  due: z.enum(['', 'late', '30', '60', '90']).default(''),
  officer: z.string().max(10).default(''),
});
export type DirectoryFilters = z.infer<typeof directoryFiltersSchema>;
export const EMPTY_DIRECTORY_FILTERS: DirectoryFilters = { q: '', type: '', category: '', state: '', docs: '', due: '', officer: '' };

export function filterDirectory(rows: DirectoryCustomer[], f: DirectoryFilters, today: string): DirectoryCustomer[] {
  const q = f.q.trim().toLowerCase();
  return rows.filter((c) => {
    const left = c.toSend + c.extraOpen;
    const days = daysUntil(c.reviewDue, today);
    if (q && !`${c.customerId} ${c.name ?? ''}`.toLowerCase().includes(q)) return false;
    if (f.type && c.businessType !== f.type) return false;
    if (f.category && !inCategory(c, f.category)) return false;
    if (f.state && reviewState(c, today) !== f.state) return false;
    if (f.docs === 'none' && left !== 0) return false;
    if (f.docs === 'some' && (left < 1 || left > 2)) return false;
    if (f.docs === 'many' && left < 3) return false;
    if (f.due === 'late' && !(days !== null && days < 0)) return false;
    if (f.due && f.due !== 'late' && !(days !== null && days >= 0 && days <= Number(f.due))) return false;
    if (f.officer && c.officer !== f.officer) return false;
    return true;
  });
}

/** Dubai calendar date for "today". */
export function dubaiToday(nowMs = Date.now()): string {
  return new Date(nowMs + 4 * 3_600_000).toISOString().slice(0, 10);
}
