import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { askInputSchema } from './ai-assist';

export const askStaffAI = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => askInputSchema.parse(d)).handler(async ({ data, context }) => {
  const { requireStaff } = await import('./viewer.server');
  const viewer = await requireStaff(context);
  const { askAI } = await import('./ai-assist.server');
  const answer = await askAI(viewer, data);
  const { logActivity } = await import('./activity.server');
  await logActivity(context, viewer, { action: 'ask_ai', inputs: { question: data.question, ...(data.customerId ? { customerId: data.customerId } : {}) }, summary: `${answer.kind}: ${answer.answer.slice(0, 160)}`, customerId: data.customerId ?? null });
  return answer;
});
