import { describe, expect, it } from 'vitest';
import { addWorkingHours, dueUrgency, formatDueDateTime, getCallbackSlots, workingHoursBetween } from '@/lib/working-hours';
import { buildIcsContent, canSendReminder, expiryChipTone, mapRuleFailedToGuideKey, renewByDate } from '@/lib/reminders';

describe('72-working-hour clock (Doc07 s4)', () => {
  it('skips Saturday and Sunday when adding 72 working hours', () => {
    // Thu 11 Dec 2026 14:00 UAE = 10:00 UTC -> +72 working hours = Tue 16 Dec 2026 14:00 UAE (skips Sat 12 & Sun 13)
    // Wait: 2026-12-10 is Thu, 2026-12-11 is Fri!
    // Start Fri 11 Dec 2026 14:00 UAE (10:00 UTC): 10h left Fri + 24h Mon + 24h Tue + 14h Wed = Wed 16 Dec 2026 14:00 UAE
    const fri = new Date('2026-12-11T10:00:00Z');
    const due = addWorkingHours(fri, 72);
    expect(formatDueDateTime(due, 'en')).toBe('Wed 16 Dec, 14:00');
    expect(workingHoursBetween(fri, due)).toBe(72);
  });

  it('returns negative working hours when overdue and classifies urgency', () => {
    const start = new Date('2026-12-14T08:00:00Z');
    const later = new Date('2026-12-14T14:00:00Z');
    expect(workingHoursBetween(later, start)).toBe(-6);
    expect(dueUrgency(-1)).toBe('overdue');
    expect(dueUrgency(12)).toBe('amber');
    expect(dueUrgency(24)).toBe('normal');
  });

  it('generates Mon-Fri working-hour callback slots only', () => {
    const slots = getCallbackSlots(new Date('2026-12-11T10:00:00Z'), 10);
    expect(slots).toHaveLength(10);
    for (const s of slots) {
      expect(s.startsWith('Sat') || s.startsWith('Sun')).toBe(false);
    }
  });
});

describe('Reminder limits (Doc06)', () => {
  const now = new Date('2026-12-20T12:00:00Z').getTime();

  it('allows first reminder, blocks within 7 days, and caps at 3 total', () => {
    expect(canSendReminder([], null, now).allowed).toBe(true);

    const threeDaysAgo = new Date(now - 3 * 86_400_000).toISOString();
    const blockedWeek = canSendReminder([{ document_code: null, sent_at: threeDaysAgo }], null, now);
    expect(blockedWeek.allowed).toBe(false);
    expect(blockedWeek.reason).toBe('one_per_week');

    const eightDaysAgo = new Date(now - 8 * 86_400_000).toISOString();
    expect(canSendReminder([{ document_code: null, sent_at: eightDaysAgo }], null, now).allowed).toBe(true);

    const threeOld = [
      { document_code: null, sent_at: new Date(now - 30 * 86_400_000).toISOString() },
      { document_code: null, sent_at: new Date(now - 20 * 86_400_000).toISOString() },
      { document_code: null, sent_at: new Date(now - 10 * 86_400_000).toISOString() },
    ];
    const blockedMax = canSendReminder(threeOld, null, now);
    expect(blockedMax.allowed).toBe(false);
    expect(blockedMax.reason).toBe('max_three');

    // Document-specific reminder is tracked separately from review-level
    expect(canSendReminder(threeOld, 'TL', now).allowed).toBe(true);
  });
});

describe('Vault renewal dates, expiry chips, ICS and fix guides', () => {
  it('sets TL renew-by date to expiry minus 30 days and keeps other documents at expiry', () => {
    expect(renewByDate('2026-01-31', 'TL')).toBe('2026-01-01');
    expect(renewByDate('2026-05-18', 'IDO')).toBe('2026-05-18');
  });

  it('colours days-to-expiry chips red (<30d TL or expired), amber (<90d), green otherwise', () => {
    expect(expiryChipTone(20, 'TL')).toBe('red');
    expect(expiryChipTone(20, 'IDO')).toBe('amber');
    expect(expiryChipTone(-2, 'IDO')).toBe('red');
    expect(expiryChipTone(60, 'TL')).toBe('amber');
    expect(expiryChipTone(120, 'TL')).toBe('green');
  });

  it('builds a valid ICS calendar payload', () => {
    const ics = buildIcsContent('Renew Trade Licence', '2026-12-20', 'Renew by 2026-12-20');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220');
    expect(ics).toContain('DTEND;VALUE=DATE:20261221');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('maps ruleFailed codes to fix_guides keys', () => {
    expect(mapRuleFailedToGuideKey('expired')).toBe('expired');
    expect(mapRuleFailedToGuideKey('minimum_validity')).toBe('expired');
    expect(mapRuleFailedToGuideKey('issued_within')).toBe('issued_too_long_ago');
    expect(mapRuleFailedToGuideKey('pages')).toBe('pages_missing');
    expect(mapRuleFailedToGuideKey('name_differs')).toBe('name_differs');
  });
});