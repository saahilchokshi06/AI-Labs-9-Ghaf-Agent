import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Viewer } from './accounts';
import { AI_DAILY_CAP, AI_SWITCH_OFF, AI_SWITCH_ON, type AiStatus } from './ai-limit';
import { FILE_READ } from './file-reading';
import { NABAT } from './nabat';
import { dubaiToday } from './review-dates';

/** Reads the switch and today's count (UAE day). Nabat and files read for customers have their own limits. If either can't be read, the AI does not answer. */
export async function readAiStatus(): Promise<AiStatus> {
  const [last, count] = await Promise.all([
    supabaseAdmin.from('ai_activity_log').select('answer_kind').in('answer_kind', [AI_SWITCH_ON, AI_SWITCH_OFF]).order('time', { ascending: false }).limit(1),
    supabaseAdmin.from('ai_activity_log').select('id', { count: 'exact', head: true }).not('model', 'is', null).neq('answer_kind', FILE_READ).neq('answer_kind', NABAT).gte('time', new Date(`${dubaiToday()}T00:00:00+04:00`).toISOString()),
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

/** For the AI that customers use: null when it may answer, otherwise why not. If the switch or the count can't be read, it does not answer. */
export async function customerAiBlock(kind: string, customerId: string, cap: number, capCustomer: number): Promise<'off' | 'limit' | 'failed' | null> {
  const since = new Date(`${dubaiToday()}T00:00:00+04:00`).toISOString();
  const count = () => supabaseAdmin.from('ai_activity_log').select('id', { count: 'exact', head: true }).eq('answer_kind', kind).gte('time', since);
  const [last, all, own] = await Promise.all([
    supabaseAdmin.from('ai_activity_log').select('answer_kind').in('answer_kind', [AI_SWITCH_ON, AI_SWITCH_OFF]).order('time', { ascending: false }).limit(1),
    count(), count().eq('customer_id', customerId),
  ]);
  if (last.error || all.error || own.error || typeof all.count !== 'number' || typeof own.count !== 'number') return 'failed';
  if (last.data?.[0]?.answer_kind === AI_SWITCH_OFF) return 'off';
  return all.count >= cap || own.count >= capCustomer ? 'limit' : null;
}
