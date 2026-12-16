import { z } from 'zod';
import type { Lang } from './i18n';
import type { TicketRow } from './staff';

/** Calls are 30 minutes, Mon–Fri 09:00–17:00 UAE time (UTC+4, no daylight saving). */
const UAE_OFFSET_MS = 4 * 3_600_000;
export const CALL_TIMES = Array.from({ length: 16 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
/** How far ahead a customer can book, and the shortest notice. */
export const BOOK_AHEAD_DAYS = 28;
export const MIN_NOTICE_MS = 60 * 60_000;

/** Numbers out of "YYYY-MM-DD" or "HH:MM". */
function nums(v: string): [number, number, number] {
  const [a = 0, b = 0, c = 0] = v.split(/[-:]/).map(Number);
  return [a, b, c];
}

/** A UAE calendar day as YYYY-MM-DD. */
export function uaeDay(date: Date): string {
  return new Date(date.getTime() + UAE_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = nums(day);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for a UAE day. */
export function weekdayOf(day: string): number {
  const [y, m, d] = nums(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * UAE public holidays with a fixed date, as MM-DD. No calls on these days. This is the only list: add a day here.
 * The Islamic holidays move every year and are announced, so they are not here yet.
 * The 72-hour count does not use it: Doc07 s4 counts Monday to Friday.
 */
export const UAE_HOLIDAYS: Record<string, Record<Lang, string>> = {
  '12-02': { en: 'National Day', ar: 'عيد الاتحاد' },
  '12-03': { en: 'National Day', ar: 'عيد الاتحاد' },
  '01-01': { en: "New Year's Day", ar: 'رأس السنة الميلادية' },
};
/** The holiday's name, or null on any other day. */
export const holidayName = (day: string, lang: Lang): string | null => UAE_HOLIDAYS[day.slice(5)]?.[lang] ?? null;

export const isWorkingDay = (day: string) => { const w = weekdayOf(day); return w >= 1 && w <= 5 && !UAE_HOLIDAYS[day.slice(5)]; };

/** The stored slot: the call's start as an ISO time in UTC. */
export function slotAt(day: string, time: string): string {
  const [y, m, d] = nums(day);
  const [hh, mm] = nums(time);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - UAE_OFFSET_MS).toISOString();
}

/** Day and time (UAE) of a stored slot, or null for an older free-text slot. */
export function slotParts(slot: string | null | undefined): { day: string; time: string } | null {
  if (!slot || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(slot)) return null;
  const ms = Date.parse(slot);
  if (Number.isNaN(ms)) return null;
  const iso = new Date(ms + UAE_OFFSET_MS).toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** A slot a customer may book: working day, on the half hour, 09:00–16:30, at least an hour away, within four weeks. */
export function isBookableSlot(slot: string, now: Date): boolean {
  const p = slotParts(slot);
  if (!p || !isWorkingDay(p.day) || !CALL_TIMES.includes(p.time)) return false;
  if (slotAt(p.day, p.time) !== new Date(Date.parse(slot)).toISOString()) return false;
  const ms = Date.parse(slot);
  return ms >= now.getTime() + MIN_NOTICE_MS && p.day <= addDays(uaeDay(now), BOOK_AHEAD_DAYS);
}

export const slotSchema = z.string().refine((s) => slotParts(s) !== null, 'Pick a time from the calendar.');

const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const MONTH_NAMES: Record<Lang, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ar: AR_MONTHS,
};
/** Short day names for a calendar header (narrow phone columns). */
export const SHORT_DAYS: Record<Lang, string[]> = { en: EN_DAYS, ar: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'] };

/** "Thu 17 Dec" / "الخميس 17 ديسمبر" (Western digits in Arabic too). */
export function formatDay(day: string, lang: Lang): string {
  const [, m, d] = nums(day);
  const w = weekdayOf(day);
  return lang === 'ar' ? `${AR_DAYS[w]} ${d} ${AR_MONTHS[m - 1]}` : `${EN_DAYS[w]} ${d} ${EN_MONTHS[m - 1]}`;
}

/** "Thu 17 Dec, 10:30"; an older free-text slot is shown as written. */
export function formatSlot(slot: string | null | undefined, lang: Lang): string {
  const p = slotParts(slot);
  if (!p) return slot ?? '';
  return `${formatDay(p.day, lang)}${lang === 'ar' ? '، ' : ', '}${p.time}`;
}

/** Calls that still hold a time: waiting for an officer, confirmed, or a new time waiting for the customer. */
export function holdsSlot(t: Pick<TicketRow, 'ticket_type' | 'status' | 'callback_slot'>): boolean {
  return t.ticket_type === 'callback' && t.status !== 'closed' && slotParts(t.callback_slot) !== null;
}

/** A slot is full when every service officer already has a call then. */
export function fullSlots(tickets: Pick<TicketRow, 'ticket_type' | 'status' | 'callback_slot'>[], officers: number): string[] {
  const count = new Map<string, number>();
  for (const t of tickets) if (holdsSlot(t)) { const k = new Date(Date.parse(t.callback_slot!)).toISOString(); count.set(k, (count.get(k) ?? 0) + 1); }
  return [...count].filter(([, n]) => n >= Math.max(1, officers)).map(([k]) => k);
}

/**
 * After a call is saved: are there now more calls at this time than staff to take them? Two people can pass the
 * "is it free" check in the same second, so each save looks again. The last one saved always sees the rest, so a time never ends up with too many calls.
 */
export function placeAt(slot: string, id: string, tickets: Pick<TicketRow, 'id' | 'ticket_type' | 'status' | 'callback_slot'>[], officers: number): 'fits' | 'wait' | 'lost' {
  const ms = Date.parse(slot);
  const ids = tickets.filter((t) => holdsSlot(t) && Date.parse(t.callback_slot!) === ms).map((t) => t.id).sort();
  const room = Math.max(1, officers);
  if (ids.length <= room) return 'fits';
  // Both saw each other: the one later in the order leaves, the other waits a moment and looks again.
  return ids.indexOf(id) < room ? 'wait' : 'lost';
}

/** A call code: CB- and four digits, or six after a few codes that were already in use. */
export function newCallCode(attempt: number): string {
  const size = attempt < 3 ? 9_000 : 900_000;
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % size;
  return `CB-${size / 9 + n}`;
}

/** Where a call stands, in the words the customer sees. */
export type CallState = 'requested' | 'confirmed' | 'new_time';
export function callState(status: TicketRow['status']): CallState | null {
  if (status === 'new') return 'requested';
  if (status === 'waiting_on_customer') return 'new_time';
  if (status === 'closed') return null;
  return 'confirmed';
}

/** The Monday of the week a day falls in (weeks run Mon–Fri for calls). */
export function mondayOf(day: string): string {
  const w = weekdayOf(day);
  return addDays(day, w === 0 ? -6 : 1 - w);
}

// ---------- Calendar views (staff) ----------

/** Same day of another month; the last day when that month is shorter. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = nums(day);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** The weeks of a month, Monday to Sunday, with the days before and after that fill them. */
export function monthWeeks(day: string): string[][] {
  const first = `${day.slice(0, 7)}-01`;
  const weeks: string[][] = [];
  for (let start = mondayOf(first); start.slice(0, 7) <= day.slice(0, 7); start = addDays(start, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  return weeks;
}

/** The next (1) or previous (-1) Monday-to-Friday day. A holiday is still shown, with its name. */
export function shiftWeekday(day: string, dir: 1 | -1): string {
  let d = addDays(day, dir);
  while (weekdayOf(d) === 0 || weekdayOf(d) === 6) d = addDays(d, dir);
  return d;
}

/** The staff member's own free times, from the requested day on (or today), for "Suggest another time". Never the call's own time. */
export function freeTimesFor(actorId: string, calls: { assigned_to: string | null; callback_slot?: string | null }[], staff: number, from: string, now: Date, skip: string | null, limit = 6): string[] {
  const busy = new Set(calls.filter((c) => c.assigned_to === actorId).map((c) => c.callback_slot));
  const count = new Map<string, number>();
  for (const c of calls) if (c.callback_slot) count.set(c.callback_slot, (count.get(c.callback_slot) ?? 0) + 1);
  const out: string[] = [];
  for (let i = 0; i < 21 && out.length < limit; i++) {
    const day = addDays(from, i);
    if (!isWorkingDay(day)) continue;
    for (const time of CALL_TIMES) {
      const s = slotAt(day, time);
      if (s !== skip && isBookableSlot(s, now) && !busy.has(s) && (count.get(s) ?? 0) < Math.max(1, staff)) out.push(s);
      if (out.length >= limit) break;
    }
  }
  return out;
}
