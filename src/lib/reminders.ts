import { addDays, format, parseISO } from 'date-fns';

const WEEK_MS = 7 * 86_400_000;

export interface ReminderEntry {
  document_code: string | null;
  sent_at: string;
}

/** Doc06 contact rules: max 1 reminder per week and max 3 total per review or per document. */
export function canSendReminder(
  existing: ReminderEntry[],
  documentCode: string | null,
  nowMs = Date.now(),
): { allowed: boolean; totalSent: number; lastSentAt: string | null; reason?: 'max_three' | 'one_per_week' } {
  const scoped = existing
    .filter((r) => (documentCode === null ? r.document_code === null : r.document_code === documentCode))
    .sort((a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime());
  const totalSent = scoped.length;
  const lastSentAt = scoped[0]?.sent_at ?? null;
  if (totalSent >= 3) return { allowed: false, totalSent, lastSentAt, reason: 'max_three' };
  if (lastSentAt && nowMs - new Date(lastSentAt).getTime() < WEEK_MS) {
    return { allowed: false, totalSent, lastSentAt, reason: 'one_per_week' };
  }
  return { allowed: true, totalSent, lastSentAt };
}

/** Trade licence renew-by date is expiry minus 30 days; other documents use expiry date. */
export function renewByDate(expiryDate: string, documentCode: string): string {
  const parsed = parseISO(expiryDate);
  return documentCode === 'TL' ? format(addDays(parsed, -30), 'yyyy-MM-dd') : expiryDate;
}

/** Days-to-expiry colour chip: red under 30 days for TL (or expired), amber under 90 days, green otherwise. */
export function expiryChipTone(daysLeft: number, documentCode: string): 'red' | 'amber' | 'green' {
  if (daysLeft < 0) return 'red';
  if (documentCode === 'TL' && daysLeft < 30) return 'red';
  if (daysLeft < 90) return 'amber';
  return 'green';
}

/** Generate an .ics calendar event for a renew-by date (all-day event). */
export function buildIcsContent(title: string, dateYmd: string, description: string): string {
  const start = dateYmd.replace(/-/g, '');
  const end = format(addDays(parseISO(dateYmd), 1), 'yyyyMMdd');
  const clean = (s: string) => s.replace(/[\r\n,;\\]/g, ' ');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ghaf Bank//Document Vault//EN',
    'BEGIN:VEVENT',
    `UID:ghaf-${start}-${clean(title).slice(0, 20)}@ghafbank.local`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${clean(title)}`,
    `DESCRIPTION:${clean(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export type FixGuideKey =
  | 'unreadable'
  | 'issued_too_long_ago'
  | 'wrong_document'
  | 'expired'
  | 'pages_missing'
  | 'name_differs';

/** Map document-check ruleFailed codes to the matching fix_guides reason_key. */
export function mapRuleFailedToGuideKey(ruleFailed: string | null): FixGuideKey {
  if (ruleFailed === 'expired' || ruleFailed === 'minimum_validity' || ruleFailed === 'tenancy_ended') return 'expired';
  if (ruleFailed === 'issued_within') return 'issued_too_long_ago';
  if (ruleFailed === 'pages') return 'pages_missing';
  if (ruleFailed === 'name_differs') return 'name_differs';
  if (ruleFailed === 'unreadable') return 'unreadable';
  return 'wrong_document';
}