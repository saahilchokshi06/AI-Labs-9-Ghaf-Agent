// Demo review dates are relative to today (Asia/Dubai); a deadline before today is never shown.
export function addDaysIso(isoDay: string, days: number): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function demoReviewDates(todayIso: string, openedOffset = -5, dueOffset = 30): { openedOn: string; dueOn: string } {
  const dueOn = addDaysIso(todayIso, Math.max(0, dueOffset));
  return { openedOn: addDaysIso(todayIso, openedOffset), dueOn: dueOn < todayIso ? todayIso : dueOn };
}
/** A stored time as a Dubai day and clock time: "2026-12-16 13:28". */
export function dubaiDateTime(iso: string): string {
  return new Date(Date.parse(iso) + 4 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
}
export function dubaiToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
