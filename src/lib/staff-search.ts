/** The staff page's address: which tab is open and how its list is filtered, so Back and Reload return to the same view. */
import type { TicketType } from './staff';

export const TICKET_CHIPS = ['open', 'due', 'new', 'approval', 'waiting', 'closed'] as const;
export type TicketChip = (typeof TICKET_CHIPS)[number];
export const TICKET_TYPES: TicketType[] = ['document_check', 'person_review', 'exception', 'callback'];

const TEXT_KEYS = ['customer', 'setup', 'setupKind', 'setupDoc', 'setupAuthor', 'setupFrom', 'setupTo', 'insights', 'tab', 'md', 'insightsFrom', 'insightsTo', 'insightsDoc', 'insightsType',
  // Tickets tab: list, only my tickets, ticket type, customer and search words.
  'show', 'mine', 'ticketType', 'ticketCustomer', 'q'] as const;
export type StaffSearch = { [K in (typeof TEXT_KEYS)[number]]?: string | undefined } & { setupPage?: number | undefined };

/** Keeps what is readable and drops the rest. A mistyped address never breaks the page. */
export function parseStaffSearch(raw: Record<string, unknown>): StaffSearch {
  const out: StaffSearch = {};
  for (const key of TEXT_KEYS) {
    const v = raw[key];
    if (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean') out[key] = String(v).slice(0, 200);
  }
  const page = Number(raw['setupPage']);
  if (raw['setupPage'] !== undefined && Number.isInteger(page) && page >= 0) out.setupPage = page;
  return out;
}

export interface TicketFilters { chip: TicketChip; onlyMine: boolean; type: 'all' | TicketType; customer: string; q: string }
export function ticketFilters(s: StaffSearch): TicketFilters {
  return {
    chip: (TICKET_CHIPS as readonly string[]).includes(s.show ?? '') ? (s.show as TicketChip) : 'open',
    onlyMine: s.mine === 'yes',
    type: (TICKET_TYPES as string[]).includes(s.ticketType ?? '') ? (s.ticketType as TicketType) : 'all',
    customer: s.ticketCustomer ?? 'all',
    q: s.q ?? '',
  };
}
/** Only what differs from the plain list goes in the address. */
export function ticketFilterSearch(f: Partial<TicketFilters>): Pick<StaffSearch, 'show' | 'mine' | 'ticketType' | 'ticketCustomer' | 'q'> {
  return {
    ...('chip' in f ? { show: f.chip === 'open' ? undefined : f.chip } : {}),
    ...('onlyMine' in f ? { mine: f.onlyMine ? 'yes' : undefined } : {}),
    ...('type' in f ? { ticketType: f.type === 'all' ? undefined : f.type } : {}),
    ...('customer' in f ? { ticketCustomer: f.customer === 'all' ? undefined : f.customer } : {}),
    ...('q' in f ? { q: f.q?.trim() || undefined } : {}),
  };
}
export const NO_TICKET_FILTERS = { show: undefined, mine: undefined, ticketType: undefined, ticketCustomer: undefined, q: undefined } as const;
