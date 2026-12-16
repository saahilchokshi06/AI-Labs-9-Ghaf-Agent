/** Limits on the staff AI. The count and the switch both live in ai_activity_log, so there is no new table. */

/** AI answers a day, for all staff together. Fixed replies ("A compliance officer decides this.") use no AI and do not count. */
export const AI_DAILY_CAP = 100;
/** A switch row in ai_activity_log. The newest one decides; with none, the AI is on. */
export const AI_SWITCH_ON = 'switch_on';
export const AI_SWITCH_OFF = 'switch_off';

export interface AiStatus { on: boolean; used: number; cap: number }
export interface StaffAiStatus extends AiStatus { canSwitch: boolean }

/** Why the AI can't answer, in plain words, or null when it can. */
export function aiBlock(s: AiStatus, usesModel: boolean): string | null {
  if (!s.on) return 'The AI is turned off for all staff.';
  if (usesModel && s.used >= s.cap) return `The AI has reached its limit of ${s.cap} answers for today.`;
  return null;
}
