// Staff "Ask the AI": builds facts from the allowed tables only, calls Lovable AI, checks the answer, logs it.
import { streamResponse, GatewayError } from '@lovable.dev/ai-gateway';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { dubaiToday } from './review-dates';
import { AI_PERSON, capWords, AI_DECIDES, AI_NOT_IN_DATA, AI_SENIOR_DECIDES, checkAnswer, customerIdIn, cutoffFrom, stopRule, type AskAnswer, type AskInput } from './ai-assist';
import { aiBlock } from './ai-limit';
import { readAiStatus } from './ai-limit.server';
import type { Viewer } from './accounts';

const MODEL = 'openai/gpt-6-luna' as const;

async function buildFacts(customerId: string | undefined) {
  const today = dubaiToday();
  const facts: Record<string, unknown> = { today };
  const { data: rules, error } = await supabaseAdmin.from('document_rules').select('document_code, document_type, valid_rule, issued_within');
  if (error) throw new Error('Could not load rules.');
  const allCodes = (rules ?? []).map(r => r.document_code);
  if (!customerId) {
    facts['document_rules'] = rules;
    return { facts, sources: [`document_rules: ${allCodes.join(', ')}`, 'Doc07 s3'], allowed: allCodes, allCodes, held: [] as string[] };
  }
  const [{ data: pr, error: prErr }, { data: tickets, error: tErr }] = await Promise.all([
    supabaseAdmin.from('periodic_review').select('document_code, document_type, held_still_valid_and_current_at_review, why_not_valid_or_current').eq('customer_id', customerId),
    supabaseAdmin.from('tickets').select('ticket_code, document_code, ticket_type, status').eq('customer_id', customerId).is('merged_into', null).limit(50),
  ]);
  if (prErr || tErr) throw new Error('Could not load the review.');
  const isHeld = (r: { held_still_valid_and_current_at_review: string | null }) => r.held_still_valid_and_current_at_review === 'Yes';
  const toSend = (pr ?? []).filter(r => !isHeld(r));
  const held = (pr ?? []).filter(isHeld).map(r => r.document_code);
  const ruleBy = new Map((rules ?? []).map(r => [r.document_code, r]));
  const codes = toSend.map(r => r.document_code);
  facts['customer_id'] = customerId;
  facts['documents_to_send'] = toSend.map(r => {
    const rule = ruleBy.get(r.document_code);
    return { document_code: r.document_code, document_name: r.document_type ?? rule?.document_type ?? r.document_code,
      why_not_valid_or_current: r.why_not_valid_or_current, valid_rule: rule?.valid_rule ?? null, issued_within: rule?.issued_within ?? null,
      issued_on_or_after: cutoffFrom(rule?.issued_within ?? null, today) };
  });
  facts['document_rules'] = codes.map(c => ruleBy.get(c)).filter(Boolean);
  facts['tickets'] = tickets;
  const sources = [
    `periodic_review: ${[customerId, ...codes].join(', ')}`,
    `document_rules: ${codes.filter(c => ruleBy.has(c)).join(', ') || 'none'}`,
    ...(tickets?.length ? [`tickets: ${tickets.map(t => t.ticket_code).join(', ')}`] : []),
    'Doc07 s3, s6',
  ];
  return { facts, sources, allowed: codes, allCodes, held };
}

const INSTRUCTIONS = `You are an AI assistant for Ghaf Bank staff. You draft; a person decides.
Use only the JSON facts given. Never invent a number, date, price, rule or document. If the facts do not answer the question, set kind "not_in_data".
kind "draft": a short message to the customer. Short sentences. Put each document on its own line starting with "- ". For each document in documents_to_send: document_name, the reason (why_not_valid_or_current), the rule (valid_rule, issued_within) and what to send (a current copy that meets the rule, issued on or after issued_on_or_after when given). Never ask for a document not in documents_to_send.
kind "explain": a short plain explanation for staff.\nAlways under 120 words. If the question is about anything outside the facts, use not_in_data.
Never mention industry risk, risk ratings or the review cycle. Never say accepted, approved, rejected or refused, in any form or language (the rule "Approved by the firm's board" may be quoted). Never offer or mention a discount. Never claim to be a person; if asked, say you are an AI assistant.
Write in the requested language. Use Western digits.`;

async function callModel(question: string, lang: 'en' | 'ar', facts: unknown): Promise<{ kind: 'draft' | 'explain' | 'not_in_data'; answer: string }> {
  const stream = await streamResponse({
    model: MODEL,
    service_tier: 'default',
    reasoning: { effort: 'low' },
    max_output_tokens: 600,
    instructions: INSTRUCTIONS,
    input: [{ role: 'user', content: `Language: ${lang === 'ar' ? 'Arabic' : 'English'}\nQuestion: ${question}\nFacts JSON:\n${JSON.stringify(facts)}` }],
    text: { format: { type: 'json_schema', name: 'ai_answer', strict: true, schema: {
      type: 'object', additionalProperties: false, required: ['kind', 'answer'],
      properties: { kind: { type: 'string', enum: ['draft', 'explain', 'not_in_data'] }, answer: { type: 'string' } },
    } } },
  });
  let text = '';
  for await (const ev of stream) if (ev.type === 'response.output_text.delta') text += ev.delta;
  const parsed = JSON.parse(text) as { kind: 'draft' | 'explain' | 'not_in_data'; answer: string };
  return parsed;
}

export async function askAI(viewer: Viewer, input: AskInput): Promise<AskAnswer> {
  const customerId = customerIdIn(input.question) ?? input.customerId;
  const stop = stopRule(input.question);
  const blocked = aiBlock(await readAiStatus(), !stop);
  if (blocked) throw new Error(blocked);
  let result: AskAnswer;
  if (stop) {
    result = { kind: stop, answer: stop === 'person' ? AI_PERSON : stop === 'senior_decision' ? AI_SENIOR_DECIDES : AI_DECIDES, sources: [stop === 'person' ? 'Doc06 A7' : 'Doc07 s7'] };
  } else {
    const { facts, sources, allowed, allCodes, held } = await buildFacts(customerId);
    let out: { kind: 'draft' | 'explain' | 'not_in_data'; answer: string };
    try { out = await callModel(input.question, input.lang, facts); }
    catch (e) {
      console.error('Ask the AI failed', e instanceof GatewayError ? e.code : 'parse');
      throw new Error(e instanceof GatewayError && e.httpStatus === 402 ? 'AI credits have run out.' : 'The AI could not answer. Please try again.');
    }
    const ok = out.kind !== 'not_in_data' && checkAnswer(out.answer, JSON.stringify(facts), allowed, allCodes, out.kind === 'draft' ? held : []);
    result = ok ? { kind: out.kind, answer: capWords(out.answer.trim(), 120), sources } : { kind: 'not_in_data', answer: AI_NOT_IN_DATA, sources };
  }
  const { error } = await supabaseAdmin.from('ai_activity_log').insert({
    user_account_id: viewer.accountId, role: viewer.role, customer_id: customerId ?? null,
    question: input.question, answer: result.answer, answer_kind: result.kind, sources: result.sources, model: stop ? null : MODEL,
  });
  if (error) throw new Error('Could not log the AI answer.');
  return result;
}
