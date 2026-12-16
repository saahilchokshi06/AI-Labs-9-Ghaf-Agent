import { describe, expect, it } from 'vitest';
import { previousPage } from '@/lib/back-trail';
import { parseStaffSearch, ticketFilters, ticketFilterSearch } from '@/lib/staff-search';
import { insightsFromSearch, rangeProblem, ticketTrends } from '@/lib/insights';
import { ownerLabel } from '@/components/ghaf/StaffTicketList';
import type { TicketRow } from '@/lib/staff';

describe('Back button', () => {
  it('returns to the page the person came from', () => {
    const trail = { 0: '/staff', 1: '/staff?tab=calendar', 2: '/staff/tickets/TK-0006' };
    expect(previousPage(trail, 2, '/staff/tickets/TK-0006')).toBe('/staff?tab=calendar');
    expect(previousPage(trail, 1, '/staff?tab=calendar')).toBe('/staff');
  });
  it('has no page before a shared link or a fresh sign-in', () => {
    expect(previousPage({ 0: '/staff/tickets/TK-0006' }, 0, '/staff/tickets/TK-0006')).toBeNull();
    expect(previousPage({ 0: '/', 1: '/staff?tab=tickets' }, 1, '/staff?tab=tickets')).toBeNull();
    expect(previousPage({ 0: '/login?mode=register', 1: '/businesses' }, 1, '/businesses')).toBeNull();
  });
  it('works between public pages, and never from one into a signed-in page', () => {
    expect(previousPage({ 0: '/documents', 1: '/login' }, 1, '/login')).toBe('/documents');
    expect(previousPage({ 0: '/review', 1: '/documents' }, 1, '/documents')).toBeNull();
  });
});

describe('ticket filters in the address', () => {
  it('reads back what it wrote', () => {
    const f = { chip: 'closed' as const, onlyMine: true, type: 'callback' as const, customer: 'CU-00435', q: 'ADR' };
    expect(ticketFilters(parseStaffSearch(ticketFilterSearch(f)))).toEqual(f);
  });
  it('keeps the plain list out of the address', () => {
    expect(Object.values(ticketFilterSearch({ chip: 'open', onlyMine: false, type: 'all', customer: 'all', q: ' ' })).every((v) => v === undefined)).toBe(true);
  });
  it('drops what it cannot read instead of failing', () => {
    expect(parseStaffSearch({ q: 101, tab: ['x'], show: { a: 1 }, setupPage: 'two', other: 'y' })).toEqual({ q: '101' });
    expect(ticketFilters({ show: 'nonsense', ticketType: 'admin' })).toMatchObject({ chip: 'open', type: 'all' });
  });
});

describe('Insights dates', () => {
  const now = '2026-12-16T08:00:00Z';
  it('falls back to the last 30 days when the start is after the end, and says why', () => {
    const r = insightsFromSearch({ insightsFrom: '2026-12-16', insightsTo: '2026-12-01' }, now);
    expect(r.problem).toBe('order');
    expect(r.typed).toEqual({ from: '2026-12-16', to: '2026-12-01' });
    expect(r.filters).toMatchObject({ from: '2026-11-17', to: '2026-12-16' });
  });
  it('catches a start date after today when no end date is set', () => {
    expect(insightsFromSearch({ insightsFrom: '2026-12-20' }, now).problem).toBe('order');
  });
  it('refuses days that do not exist and half-typed years', () => {
    expect(rangeProblem('2026-02-31', '2026-12-01')).toBe('day');
    expect(rangeProblem('0202-12-01', '2026-12-01')).toBe('day');
    expect(rangeProblem('', '2026-12-01')).toBe('day');
    expect(rangeProblem('2026-12-01', '2026-12-01')).toBeNull();
  });
  it('drops an unknown document or ticket type', () => {
    expect(insightsFromSearch({ insightsDoc: 'x;', insightsType: 'admin' }, now).filters).toMatchObject({ document: '', type: '' });
  });
  it('counts where the tickets opened in the period are now, closed ones too', () => {
    const t = (registered_at: string, status: string) => ({ ticket_type: 'document_check', registered_at, status, decided_by: null, decided_at: null });
    expect(ticketTrends([t('2026-12-14T06:00:00Z', 'closed'), t('2026-12-15T06:00:00Z', 'new'), t('2026-11-01T06:00:00Z', 'new')], '2026-12-14', '2026-12-16').statuses)
      .toEqual([{ key: 'closed', value: 1 }, { key: 'new', value: 1 }]);
  });
});

describe('owner column', () => {
  const tk = (over: Partial<TicketRow>) => ({ status: 'new', assigned_to: null, decided_by: null, ...over }) as TicketRow;
  it('says who holds the ticket, and marks your own', () => {
    expect(ownerLabel(tk({}), 'SO-01', 'en')).toBe('Unassigned');
    expect(ownerLabel(tk({ assigned_to: 'SO-01' }), 'SO-01', 'en')).toBe('SO-01 (you)');
    expect(ownerLabel(tk({ assigned_to: 'SO-01' }), 'CO-01', 'en')).toBe('SO-01');
    expect(ownerLabel(tk({ status: 'closed', decided_by: 'SCO-01' }), 'CO-01', 'en')).toBe('SCO-01');
  });
});
