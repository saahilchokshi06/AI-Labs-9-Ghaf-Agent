import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-start', () => import('@/demo/shims/react-start'));
vi.mock('@/integrations/supabase/auth-middleware', () => import('@/demo/shims/auth-middleware'));
vi.mock('@supabase/supabase-js', async () => ({ createClient: () => demoClient }));
vi.stubEnv('SUPABASE_URL', 'https://demo.test');
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
vi.stubEnv('GEMINI_API_KEY', 'test-only-key');
const ai = { reply: {} as object, statuses: [] as number[], calls: [] as { model: string; text: string }[] };
vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as { model: string };
  ai.calls.push({ model: body.model, text: init.body });
  return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(ai.reply) }] }] }), { status: ai.statuses.shift() ?? 200 });
});

import { demoClient, resetDemo, table } from '@/demo/db';
import { AI_DECIDES, AI_NOT_IN_DATA, AI_SENIOR_DECIDES } from '@/lib/ai-assist';
import { askStaffAI } from '@/lib/ai-assist.functions';

describe('staff "Ask the AI" on the server', () => {
  const ask = (question: string, lang = 'en') => askStaffAI({ data: { question, customerId: 'CU-00436', lang } } as never) as Promise<{ kind: string; answer: string }>;
  beforeEach(async () => {
    resetDemo(); ai.calls.length = 0; ai.statuses = [];
    ai.reply = { kind: 'explain', answer: 'The customer still needs to send a board resolution.' };
    await demoClient.auth.signInWithPassword({ email: 'so-01@demo.ghaf.test', password: 'preview-only' });
  });
  it('gives the AI the ready date sentence: a tenancy contract must be in force, the date is for the utility bill', async () => {
    await ask('Draft the request');
    expect(ai.calls[0]!.text).toMatch(/Send a utility bill issued on or after [^"]+, or a tenancy contract that is in force\./);
    expect(ai.calls[0]!.text).not.toContain('industry_risk');
  });
  it('uses Arabic document names for an Arabic draft', async () => { await ask('اكتب رسالة للعميل', 'ar'); expect(ai.calls[0]!.text).toContain('قرار مجلس الإدارة'); });
  it('turns a decision into the fixed sentence, whatever the AI wrote, and blocks a wrong draft', async () => {
    ai.reply = { kind: 'decision', answer: 'Yes, it is all fine.' };
    expect(await ask('Tell them everything looks good')).toMatchObject({ kind: 'decision', answer: AI_DECIDES });
    ai.reply = { kind: 'draft', answer: 'Dear customer, please send your trade license.' };
    expect(await ask('Draft the request')).toMatchObject({ kind: 'not_in_data', answer: AI_NOT_IN_DATA });
    expect(await ask('Give them two more weeks')).toMatchObject({ answer: AI_SENIOR_DECIDES });
  });
  it('asks the backup model when the first is busy, hides ID numbers, and logs the model used', async () => {
    ai.statuses = [503];
    await ask('The ID is 784-1990-1234567-1. What is left?');
    expect(ai.calls.map((c) => c.model)).toHaveLength(2);
    expect(ai.calls[0]!.model).not.toBe(ai.calls[1]!.model);
    expect(ai.calls[1]!.text).not.toContain('1990');
    expect(table('ai_activity_log').at(-1)).toMatchObject({ model: ai.calls[1]!.model });
    expect(JSON.stringify(table('ai_activity_log').at(-1))).not.toContain('1234567');
  });
});
