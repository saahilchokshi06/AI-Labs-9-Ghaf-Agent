import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { askInputSchema } from './ai-assist';
import type { StaffAiStatus } from './ai-limit';

/** Whether the staff AI can answer now: the switch, and today's count. */
export const getStaffAiStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<StaffAiStatus> => {
  const { requireStaff } = await import('./viewer.server');
  const viewer = await requireStaff(context);
  const { readAiStatus } = await import('./ai-limit.server');
  return { ...(await readAiStatus()), canSwitch: viewer.role === 'senior_compliance_officer' };
});

/** The off switch, for the senior compliance officer only. Works at once for all staff. */
export const setStaffAi = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => z.object({ on: z.boolean() }).strict().parse(d)).handler(async ({ data, context }): Promise<{ ok: true }> => {
  const { requireStaff } = await import('./viewer.server');
  const viewer = await requireStaff(context);
  if (viewer.role !== 'senior_compliance_officer') throw new Error('Only a senior compliance officer can turn the AI on or off.');
  const { switchAi } = await import('./ai-limit.server');
  await switchAi(viewer, data.on);
  const { logActivity } = await import('./activity.server');
  await logActivity(context, viewer, { action: 'switch_ai', inputs: { on: data.on }, summary: data.on ? 'Staff AI turned on' : 'Staff AI turned off' });
  return { ok: true };
});

export const askStaffAI = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => askInputSchema.parse(d)).handler(async ({ data, context }) => {
  const { requireStaff } = await import('./viewer.server');
  const viewer = await requireStaff(context);
  const { askAI } = await import('./ai-assist.server');
  const answer = await askAI(viewer, data);
  const { logActivity } = await import('./activity.server');
  await logActivity(context, viewer, { action: 'ask_ai', inputs: { question: data.question, ...(data.customerId ? { customerId: data.customerId } : {}) }, summary: `${answer.kind}: ${answer.answer.slice(0, 160)}`, customerId: data.customerId ?? null });
  return answer;
});
