/** Presentation stage only: never represents an officer or compliance decision. */
export function activeNextStep(total: number, sent: number): 1 | 2 {
  return sent < total ? 1 : 2;
}
