import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { REVIEW_CUSTOMER_IDS as REVIEW_IDS } from './review';
import { INVESTMENT_FUND_TYPE, type DirectoryCustomer } from './customer-directory';
import { demoReviewDates, dubaiToday } from './review-dates';

/** Server only. The caller has already checked the user is staff. Never selects industry_risk or the review reason. */
export async function loadCustomerDirectory(): Promise<DirectoryCustomer[]> {
  // periodic_review holds thousands of rows; the API returns at most 1,000 per call, so read it in pages.
  const reviewRows = async () => {
    const out: { customer_id: string; document_code: string; business_type: string | null; ghaf_holds_document: string | null; held_still_valid_and_current_at_review: string | null }[] = [];
    for (let from = 0; from < 50_000; from += 1000) {
      const { data, error } = await supabaseAdmin.from('periodic_review')
        .select('customer_id, document_code, business_type, ghaf_holds_document, held_still_valid_and_current_at_review')
        .order('customer_id').order('document_code').range(from, from + 999);
      if (error) throw new Error('Could not load customers.');
      out.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return { data: out };
  };
  const [{ data: review }, { data: profiles }, { data: demos }, { data: reviews }, { data: accounts }, { data: tickets }, { data: extras }, { data: undone }, { data: dates }] = await Promise.all([
    reviewRows(),
    supabaseAdmin.from('customer_profiles').select('customer_id, legal_name, trading_name, business_type, country_incorporated, holds_financial_licence, holds_bank_account'),
    supabaseAdmin.from('demo_customers').select('customer_id, business_name'),
    supabaseAdmin.from('customer_reviews').select('customer_id, status, completed_at'),
    supabaseAdmin.from('account_links').select('account_id').like('account_id', 'CU-%'),
    supabaseAdmin.from('tickets').select('customer_id, status, assigned_to, registered_at').is('merged_into', null),
    supabaseAdmin.from('customer_document_requests').select('customer_id, batch_id, sent_at, retired_at').is('sent_at', null).is('retired_at', null),
    supabaseAdmin.from('document_setup_batches').select('id').not('undone_at', 'is', null),
    supabaseAdmin.from('demo_review_dates').select('customer_id, opened_offset_days, due_offset_days'),
  ]);
  const today = dubaiToday();
  const profileOf = new Map((profiles ?? []).map((x) => [x.customer_id, x]));
  const demoName = new Map((demos ?? []).map((x) => [x.customer_id, x.business_name]));
  const reviewOf = new Map((reviews ?? []).map((x) => [x.customer_id, x]));
  const dateOf = new Map((dates ?? []).map((x) => [x.customer_id, x]));
  const undoneIds = new Set((undone ?? []).map((b) => b.id));
  const ids = new Set<string>([...REVIEW_IDS, ...(accounts ?? []).map((a) => a.account_id), ...(review ?? []).map((r) => r.customer_id), ...(tickets ?? []).map((t) => t.customer_id)]);
  const group = <T extends { customer_id: string }>(list: T[] | null | undefined) => { const m = new Map<string, T[]>(); for (const x of list ?? []) { const a = m.get(x.customer_id); if (a) a.push(x); else m.set(x.customer_id, [x]); } return m; };
  const byReview = group(review), byTicket = group(tickets), byExtra = group(extras);
  const rows: DirectoryCustomer[] = [];
  for (const id of ids) {
    const p = profileOf.get(id);
    const rv = byReview.get(id) ?? [];
    const held = rv.filter((r) => r.ghaf_holds_document === 'Yes' && r.held_still_valid_and_current_at_review === 'Yes').length;
    const state = reviewOf.get(id);
    const dr = dateOf.get(id);
    const open = (byTicket.get(id) ?? []).filter((t) => t.status !== 'closed').sort((a, b) => String(b.registered_at).localeCompare(String(a.registered_at)));
    const businessType = p?.business_type ?? rv[0]?.business_type ?? null;
    rows.push({
      customerId: id,
      name: demoName.get(id) ?? p?.trading_name ?? p?.legal_name ?? null,
      businessType,
      country: p?.country_incorporated ?? null,
      licensedFirm: p?.holds_financial_licence === true,
      investmentFund: businessType === INVESTMENT_FUND_TYPE,
      bankAccount: p?.holds_bank_account === true,
      held,
      toSend: rv.length - held,
      extraOpen: (byExtra.get(id) ?? []).filter((e) => !undoneIds.has(e.batch_id)).length,
      // Same app-owned due date the customer sees (customer-extras); periodic_review.review_due_date stays as imported.
      reviewDue: demoReviewDates(today, dr?.opened_offset_days ?? -5, dr?.due_offset_days ?? 30).dueOn,
      completedAt: state?.completed_at ?? null,
      closed: state?.status === 'closed',
      openTickets: open.length,
      officer: open.find((t) => t.assigned_to)?.assigned_to ?? null,
    });
  }
  return rows.sort((a, b) => a.customerId.localeCompare(b.customerId));
}
