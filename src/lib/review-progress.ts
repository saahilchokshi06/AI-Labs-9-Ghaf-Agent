/** An empty request list is not a 0-of-0 submission milestone. */
export function reviewProgress(total: number, sent: number) {
  return { nothingRequested: total === 0, percentage: total === 0 ? null : Math.round(sent / total * 100), officerStep: sent === total };
}
