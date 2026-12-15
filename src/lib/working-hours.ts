import type { Lang } from './i18n';

const UAE_OFFSET_MS = 4 * 3_600_000;
const HOUR_MS = 3_600_000;

function toUae(date: Date): Date {
  return new Date(date.getTime() + UAE_OFFSET_MS);
}

function isWeekdayUae(ms: number): boolean {
  const day = new Date(ms + UAE_OFFSET_MS).getUTCDay();
  return day >= 1 && day <= 5;
}

/** Add working hours (Mon-Fri, UAE time UTC+4), skipping Saturday and Sunday. Source: Doc07 s4. */
export function addWorkingHours(start: Date, hours: number): Date {
  let cursor = start.getTime();
  let remainingMs = Math.max(0, hours) * HOUR_MS;
  while (remainingMs > 0) {
    if (isWeekdayUae(cursor)) {
      const uae = toUae(new Date(cursor));
      const endOfDayUaeMs = Date.UTC(uae.getUTCFullYear(), uae.getUTCMonth(), uae.getUTCDate() + 1, 0, 0, 0) - UAE_OFFSET_MS;
      const chunk = Math.min(remainingMs, Math.max(1, endOfDayUaeMs - cursor));
      cursor += chunk;
      remainingMs -= chunk;
    } else {
      const uae = toUae(new Date(cursor));
      const nextDayUaeMs = Date.UTC(uae.getUTCFullYear(), uae.getUTCMonth(), uae.getUTCDate() + 1, 0, 0, 0) - UAE_OFFSET_MS;
      cursor = nextDayUaeMs;
    }
  }
  return new Date(cursor);
}

/** Count signed working hours (Mon-Fri, UAE time UTC+4) from `from` to `to`. Negative when overdue. */
export function workingHoursBetween(from: Date, to: Date): number {
  const sign = to.getTime() >= from.getTime() ? 1 : -1;
  let cursor = Math.min(from.getTime(), to.getTime());
  const end = Math.max(from.getTime(), to.getTime());
  let workingMs = 0;
  while (cursor < end) {
    const uae = toUae(new Date(cursor));
    const nextDay = Date.UTC(uae.getUTCFullYear(), uae.getUTCMonth(), uae.getUTCDate() + 1, 0, 0, 0) - UAE_OFFSET_MS;
    const stepEnd = Math.min(end, nextDay);
    if (isWeekdayUae(cursor)) workingMs += stepEnd - cursor;
    cursor = stepEnd;
  }
  return sign * Math.round(workingMs / HOUR_MS);
}

export function dueUrgency(hoursLeft: number): 'overdue' | 'amber' | 'normal' {
  if (hoursLeft < 0) return 'overdue';
  if (hoursLeft < 24) return 'amber';
  return 'normal';
}

const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** Format a UAE timestamp like "Tue 16 Dec, 14:00" (Western digits in Arabic too). */
export function formatDueDateTime(date: Date, lang: Lang): string {
  const uae = toUae(date);
  const dow = uae.getUTCDay();
  const dom = uae.getUTCDate();
  const mon = uae.getUTCMonth();
  const hh = String(uae.getUTCHours()).padStart(2, '0');
  const mm = String(uae.getUTCMinutes()).padStart(2, '0');
  return lang === 'ar'
    ? `${AR_DAYS[dow]} ${dom} ${AR_MONTHS[mon]}، ${hh}:${mm}`
    : `${EN_DAYS[dow]} ${dom} ${EN_MONTHS[mon]}, ${hh}:${mm}`;
}

/** Generate upcoming 30-minute Mon-Fri working-hour slots (09:00-16:30 UAE). */
export function getCallbackSlots(now = new Date(), count = 16): string[] {
  const slots: string[] = [];
  const uaeNow = toUae(now);
  let dayOffset = 0;
  while (slots.length < count && dayOffset < 14) {
    const dayDate = new Date(Date.UTC(uaeNow.getUTCFullYear(), uaeNow.getUTCMonth(), uaeNow.getUTCDate() + dayOffset));
    const dow = dayDate.getUTCDay();
    if (dow >= 1 && dow <= 5) {
      for (let h = 9; h <= 16; h++) {
        for (const m of [0, 30]) {
          const slotUtcMs = Date.UTC(dayDate.getUTCFullYear(), dayDate.getUTCMonth(), dayDate.getUTCDate(), h, m) - UAE_OFFSET_MS;
          if (slotUtcMs > now.getTime() + 15 * 60_000) {
            const label = `${EN_DAYS[dow]} ${dayDate.getUTCDate()} ${EN_MONTHS[dayDate.getUTCMonth()]}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
            slots.push(label);
            if (slots.length >= count) break;
          }
        }
        if (slots.length >= count) break;
      }
    }
    dayOffset++;
  }
  return slots;
}