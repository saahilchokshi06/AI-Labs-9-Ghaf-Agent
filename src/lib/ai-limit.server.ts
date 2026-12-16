import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Viewer } from './accounts';
import { AI_DAILY_CAP, AI_SWITCH_OFF, AI_SWITCH_ON, type AiStatus } from './ai-limit';
import { dubaiToday } from './review-dates';

/** Reads the switch and today's count (UAE day). If either can't be read, the AI does not answer. */
export async function readAiStatus(): Promise<AiStatus> {
  const [last, count] = await Promise.all([
    supabaseAdmin.from('ai_activity_log').select('answer_kind').in('answer_kind', [AI_SWITCH_ON, AI_SWITCH_OFF]).order('time', { ascending: false }).limit(1),
    supabaseAdmin.from('ai_activity_log').select('id', { count: 'exact', head: true }).not('model', 'is', null).gte('time', new Date(`${dubaiToday()}T00:00:00+04:00`).toISOString()),
  ]);
  if (last.error || count.error || count.count === null || count.count === undefined) throw new Error('Could not check whether the AI is on.');
  return { on: last.data?.[0]?.answer_kind !== AI_SWITCH_OFF, used: count.count, cap: AI_DAILY_CAP };
}

/** Adds a switch row: the log keeps who turned it on or off, and when. */
export async function switchAi(viewer: Viewer, on: boolean): Promise<void> {
  if (!viewer.accountId || !viewer.role) throw new Error('Unauthorized');
  const { error } = await supabaseAdmin.from('ai_activity_log').insert({
    user_account_id: viewer.accountId, role: viewer.role, customer_id: null, question: 'AI switch', answer: on ? 'Turned on' : 'Turned off',
    answer_kind: on ? AI_SWITCH_ON : AI_SWITCH_OFF, sources: [], model: null,
  });
  if (error) throw new Error('Could not save the switch.');
}
