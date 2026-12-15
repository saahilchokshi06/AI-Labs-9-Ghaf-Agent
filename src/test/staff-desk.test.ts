import { describe, expect, it } from 'vitest';
import { actorFromViewer, assigneeRoleFor, canAssign, staffActorIdSchema } from '@/lib/staff';
import { daysUntil, EMPTY_DIRECTORY_FILTERS, filterDirectory, reviewState, type DirectoryCustomer } from '@/lib/customer-directory';
import { audienceIds, canAddDocumentType, canManageTeam, canOpenMasterData, newDocumentTypeSchema, newStaffSchema, nextStaffId, suggestCode } from '@/lib/master-data';
import { ticketTrends, dubaiWeekStart } from '@/lib/insights';
import { canViewActivityLog } from '@/lib/activity';

const cust = (over: Partial<DirectoryCustomer>): DirectoryCustomer => ({
  customerId: 'CU-00001', name: 'Alpha Trading', businessType: 'Trading', country: 'AE', licensedFirm: false, investmentFund: false, bankAccount: false,
  held: 3, toSend: 0, extraOpen: 0, reviewDue: '2027-01-30', completedAt: null, closed: false, openTickets: 0, officer: null, ...over,
});

describe('staff identity and assigning (Doc07 s7)', () => {
  it('acts as the signed-in staff ID, including new IDs', () => {
    expect(actorFromViewer({ accountId: 'SO-02', role: 'service_officer' })).toEqual({ id: 'SO-02', role: 'service_officer', landingTab: 'my_work' });
    expect(actorFromViewer({ accountId: 'CU-00436', role: 'customer' })).toBeNull();
    expect(staffActorIdSchema.safeParse('CO-07').success).toBe(true);
    expect(staffActorIdSchema.safeParse('XX-01').success).toBe(false);
  });
  it('only CO and SCO assign', () => {
    expect(canAssign({ role: 'service_officer' })).toBe(false);
    expect(canAssign({ role: 'compliance_officer' })).toBe(true);
    expect(canAssign({ role: 'senior_compliance_officer' })).toBe(true);
  });
  it('offers the role that fits where the ticket is', () => {
    expect(assigneeRoleFor({ ticket_type: 'document_check', status: 'new' })).toBe('service_officer');
    expect(assigneeRoleFor({ ticket_type: 'document_check', status: 'awaiting_compliance' })).toBe('compliance_officer');
    expect(assigneeRoleFor({ ticket_type: 'person_review', status: 'awaiting_senior' })).toBe('senior_compliance_officer');
    expect(assigneeRoleFor({ ticket_type: 'exception', status: 'new' })).toBe('senior_compliance_officer');
    expect(assigneeRoleFor({ ticket_type: 'document_check', status: 'closed' })).toBeNull();
  });
});

describe('Activity log and Master data access', () => {
  it('hides the Activity log from service officers', () => {
    expect(canViewActivityLog('service_officer')).toBe(false);
    expect(canViewActivityLog('compliance_officer')).toBe(true);
  });
  it('lets only SCO add document types and create IDs; CO can read Master data', () => {
    expect(canOpenMasterData('service_officer')).toBe(false);
    expect(canOpenMasterData('compliance_officer')).toBe(true);
    expect(canAddDocumentType('compliance_officer')).toBe(false);
    expect(canAddDocumentType('senior_compliance_officer')).toBe(true);
    expect(canManageTeam('compliance_officer')).toBe(false);
    expect(canManageTeam('senior_compliance_officer')).toBe(true);
  });
});

describe('Customers directory', () => {
  const today = '2026-12-15';
  const rows = [
    cust({ customerId: 'CU-00001', toSend: 3, reviewDue: '2026-12-10' }),
    cust({ customerId: 'CU-00002', name: 'Beta Fund', businessType: 'Investment fund or asset manager', investmentFund: true, country: 'GB', toSend: 1, reviewDue: '2027-01-05' }),
    cust({ customerId: 'CU-00003', completedAt: '2026-12-14T08:00:00Z' }),
    cust({ customerId: 'CU-00004', closed: true }),
  ];
  it('works out the review status', () => {
    expect(reviewState(rows[0]!, today)).toBe('overdue');
    expect(reviewState(rows[1]!, today)).toBe('to_send');
    expect(reviewState(rows[2]!, today)).toBe('with_staff');
    expect(reviewState(rows[3]!, today)).toBe('closed');
    expect(daysUntil('2026-12-20', today)).toBe(5);
  });
  it('filters by search, kind of business, documents left and due date', () => {
    const ids = (f: Partial<typeof EMPTY_DIRECTORY_FILTERS>) => filterDirectory(rows, { ...EMPTY_DIRECTORY_FILTERS, ...f }, today).map((r) => r.customerId);
    expect(ids({ q: 'beta' })).toEqual(['CU-00002']);
    expect(ids({ category: 'outside_uae' })).toEqual(['CU-00002']);
    expect(ids({ docs: 'many' })).toEqual(['CU-00001']);
    expect(ids({ due: 'late' })).toEqual(['CU-00001']);
    expect(ids({ due: '30' })).toEqual(['CU-00002']);
    expect(ids({ due: '60' })).toEqual(['CU-00002', 'CU-00003', 'CU-00004']);
  });
});

describe('New document type', () => {
  const base = { code: 'ESR', name: 'Economic substance report', whyEn: 'UAE law asks some businesses to report economic substance.', whyAr: 'يطلب القانون من بعض الشركات تقديم تقرير المادة الاقتصادية.',
    source: 'Cabinet Resolution 57 of 2020', validRule: 'The latest version', issuedWithin: '12 months', audience: { kind: 'all' } };
  it('accepts a complete type and refuses banned customer words', () => {
    expect(newDocumentTypeSchema.safeParse(base).success).toBe(true);
    expect(newDocumentTypeSchema.safeParse({ ...base, whyEn: 'Your document was rejected so send it again.' }).success).toBe(false);
    expect(newDocumentTypeSchema.safeParse({ ...base, code: 'es' }).success).toBe(false);
  });
  it('suggests an unused code', () => {
    expect(suggestCode('Economic substance report', new Set())).toBe('ESR');
    expect(suggestCode('Economic substance report', new Set(['ESR']))).toBe('ESA');
  });
  it('asks only open reviews in the chosen group', () => {
    const rows = [cust({ customerId: 'CU-00001' }), cust({ customerId: 'CU-00002', country: 'GB' }), cust({ customerId: 'CU-00003', closed: true, country: 'GB' })];
    expect(audienceIds(rows, { kind: 'all' })).toEqual(['CU-00001', 'CU-00002']);
    expect(audienceIds(rows, { kind: 'categories', categories: ['outside_uae'] })).toEqual(['CU-00002']);
    expect(audienceIds(rows, { kind: 'customers', ids: ['CU-00003', 'CU-00001'] })).toEqual(['CU-00001']);
  });
});

describe('Team user IDs', () => {
  it('creates only SO and CO IDs, numbered after the last one', () => {
    expect(newStaffSchema.safeParse({ role: 'senior_compliance_officer' }).success).toBe(false);
    expect(nextStaffId(['SO-01', 'CO-01', 'SCO-01'], 'service_officer')).toBe('SO-02');
    expect(nextStaffId(['SO-01', 'CO-01', 'CO-04'], 'compliance_officer')).toBe('CO-05');
  });
});

describe('Ticket trends', () => {
  it('counts tickets per Dubai week, weekday and hour, and closures per officer', () => {
    expect(dubaiWeekStart('2026-12-14T21:00:00Z')).toBe('2026-12-14'); // Tuesday 01:00 Dubai -> Monday 14 Dec
    const r = ticketTrends([
      { ticket_type: 'document_check', registered_at: '2026-12-14T06:00:00Z', status: 'closed', decided_by: 'CO-01', decided_at: '2026-12-14T10:00:00Z' },
      { ticket_type: 'exception', registered_at: '2026-12-08T06:00:00Z', status: 'new', decided_by: null, decided_at: null },
    ], '2026-12-07', '2026-12-15');
    expect(r.weeks.map((w) => w.start)).toEqual(['2026-12-07', '2026-12-14']);
    expect(r.weeks[1]!.counts.document_check).toBe(1);
    expect(r.heat[0]![2]).toBe(1); // Monday, 08–12 Dubai
    expect(r.closedBy).toEqual([{ id: 'CO-01', value: 1 }]);
  });
});
