import { describe, expect, it } from 'vitest';
import type { TicketStatus } from '@/lib/staff';
import { addDays, callState, formatSlot, fullSlots, holdsSlot, isBookableSlot, isWorkingDay, mondayOf, slotAt, slotParts, uaeDay } from '@/lib/callback-slots';

// Tue 15 Dec 2026, 10:00 UAE (06:00 UTC).
const NOW = new Date('2026-12-15T06:00:00Z');
const call = (slot: string | null, status: TicketStatus = 'new') => ({ ticket_type: 'callback' as const, status, callback_slot: slot });

describe('book a call: slots', () => {
  it('stores UAE times as UTC and reads them back', () => {
    expect(slotAt('2026-12-17', '10:30')).toBe('2026-12-17T06:30:00.000Z');
    expect(slotParts('2026-12-17T06:30:00.000Z')).toEqual({ day: '2026-12-17', time: '10:30' });
    expect(slotParts('2026-12-17T10:30:00+04:00')).toEqual({ day: '2026-12-17', time: '10:30' });
    expect(slotParts('Tomorrow 10:00')).toBeNull();
  });

  it('works out UAE days across midnight', () => {
    expect(uaeDay(new Date('2026-12-15T21:00:00Z'))).toBe('2026-12-16');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(isWorkingDay('2026-12-19')).toBe(false); // Saturday
    expect(isWorkingDay('2026-12-18')).toBe(true); // Friday
    expect(mondayOf('2026-12-17')).toBe('2026-12-14');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14'); // Sunday belongs to the week before
  });

  it('only lets customers book open half hours, an hour ahead, within four weeks', () => {
    expect(isBookableSlot(slotAt('2026-12-16', '09:00'), NOW)).toBe(true);
    expect(isBookableSlot(slotAt('2026-12-15', '10:30'), NOW)).toBe(false); // under an hour away
    expect(isBookableSlot(slotAt('2026-12-15', '11:00'), NOW)).toBe(true);
    expect(isBookableSlot(slotAt('2026-12-19', '10:00'), NOW)).toBe(false); // Saturday
    expect(isBookableSlot(slotAt('2026-12-16', '17:00'), NOW)).toBe(false); // after the last start
    expect(isBookableSlot(slotAt('2026-12-16', '10:15'), NOW)).toBe(false); // not on the half hour
    expect(isBookableSlot(slotAt('2027-01-12', '10:00'), NOW)).toBe(true); // 28 days ahead
    expect(isBookableSlot(slotAt('2027-01-13', '10:00'), NOW)).toBe(false);
  });

  it('marks a time full only when every staff member has a call then', () => {
    const s = slotAt('2026-12-16', '10:00');
    const t = [call(s), call(s.replace('.000Z', 'Z'), 'in_progress'), call(s, 'closed'), call('Tomorrow')];
    expect(fullSlots(t, 3)).toEqual([]);
    expect(fullSlots(t, 2)).toEqual([s]);
    expect(holdsSlot(call(s, 'closed'))).toBe(false);
    expect(holdsSlot(call('Tomorrow'))).toBe(false);
  });

  it('tells the customer where the call stands without decision words', () => {
    expect(callState('new')).toBe('requested');
    expect(callState('in_progress')).toBe('confirmed');
    expect(callState('waiting_on_customer')).toBe('new_time');
    expect(callState('closed')).toBeNull();
  });

  it('formats in both languages with Western digits', () => {
    const s = slotAt('2026-12-17', '10:30');
    expect(formatSlot(s, 'en')).toBe('Thu 17 Dec, 10:30');
    expect(formatSlot(s, 'ar')).toBe('الخميس 17 ديسمبر، 10:30');
    expect(formatSlot('Tomorrow 10:00', 'en')).toBe('Tomorrow 10:00');
  });
});
