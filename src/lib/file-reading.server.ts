// Reads an uploaded file with Gemini: clarity and dates only. Every answer goes through guardReading and is logged.
import { askGemini, GeminiError, geminiModel } from '@/lib/gemini.server';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Viewer } from './accounts';
import { customerAiBlock } from './ai-limit.server';
import { sniffFileType } from './documents';
import type { DocumentRule } from './document-check';
import {
  AI_READING_INSTRUCTIONS, AI_READING_SCHEMA, aiMayRead, compareDates, FILE_READ, FILE_READ_CAP, FILE_READ_CAP_CUSTOMER, FILE_READ_CONFIRMED,
  guardReading, MAX_READ_BYTES, savedReadingSchema, type FileReading, type SavedConfirmation,
} from './file-reading';
import type { CheckAnswers } from './document-check';
import { dubaiToday } from './review-dates';

const TIMEOUT_MS = 25_000;

const callModel = (base64: string, mime: string, documentType: string) => askGemini({
  instructions: AI_READING_INSTRUCTIONS, schema: AI_READING_SCHEMA, timeoutMs: TIMEOUT_MS,
  parts: [{ type: mime === 'application/pdf' ? 'document' : 'image', data: base64, mime_type: mime }, { type: 'text', text: `The customer says this is: ${documentType}.` }],
});

export interface ReadInput { customerId: string; documentCode: string; documentType: string; rule: DocumentRule | null; readingKey: string; base64: string }

export async function readFile(viewer: Viewer, input: ReadInput): Promise<FileReading> {
  if (!aiMayRead(input.documentCode)) return { status: 'not_read', why: 'id_document' };
  const bytes = Uint8Array.from(atob(input.base64), (c) => c.charCodeAt(0));
  if (bytes.length > MAX_READ_BYTES) return { status: 'not_read', why: 'too_big' };
  const mime = sniffFileType(bytes);
  if (mime !== 'application/pdf' && mime !== 'image/jpeg' && mime !== 'image/png') return { status: 'not_read', why: 'failed' };
  const blocked = await customerAiBlock(FILE_READ, input.customerId, FILE_READ_CAP, FILE_READ_CAP_CUSTOMER);
  if (blocked) return { status: 'not_read', why: blocked };
  let reading: Extract<FileReading, { status: 'read' }> | null = null;
  let model = geminiModel();
  try {
    const reply = await callModel(input.base64, mime, input.documentType);
    model = reply.model;
    reading = guardReading(reply.answer, input.rule, dubaiToday());
  }
  catch (e) { console.error('File reading failed', e instanceof GeminiError ? e.code : 'parse or timeout'); }
  // Log first, then answer: no log, no answer. A failed try counts towards the limit too.
  const { error } = await supabaseAdmin.from('ai_activity_log').insert({
    id: input.readingKey, user_account_id: viewer.accountId, role: viewer.role, customer_id: input.customerId,
    question: `Read file: ${input.documentCode}`, answer: reading ? JSON.stringify({ clarity: reading.clarity, problems: reading.problems, dates: reading.dates }) : 'Not read',
    answer_kind: FILE_READ, sources: [`uploaded file: ${input.documentCode}`, 'Doc07 s3'], model,
  });
  if (error) return { status: 'not_read', why: 'failed' };
  return reading ?? { status: 'not_read', why: 'failed' };
}

/** An unclear file is a "Fix needed" outcome (Doc07 s3), logged like the other checks. */
export async function logUnclear(input: { customerId: string; documentCode: string; rule: DocumentRule | null; readingKey: string; lang: 'en' | 'ar' }): Promise<void> {
  const { error } = await supabaseAdmin.from('document_check_log').insert({
    customer_id: input.customerId, document_code: input.documentCode, outcome: 'fix', rule_failed: 'unreadable', cutoff_date: null, evaluated_on: dubaiToday(),
    submission_key: input.readingKey, fingerprint: 'unreadable', rule_snapshot: input.rule as never, response_language: input.lang,
  });
  if (error && error.code !== '23505') throw new Error('Could not save the document check. Please try again.');
}

/** Keeps what the AI read next to what the customer confirmed. The AI's dates come from our own log, not from the browser. */
export async function logConfirmation(viewer: Viewer, input: { customerId: string; documentCode: string; readingKey: string; submissionKey: string; answers: CheckAnswers }): Promise<void> {
  const { data: row } = await supabaseAdmin.from('ai_activity_log').select('answer, customer_id, question, answer_kind').eq('id', input.readingKey).maybeSingle();
  if (!row || row.answer_kind !== FILE_READ || row.customer_id !== input.customerId || row.question !== `Read file: ${input.documentCode}`) return;
  let saved; try { saved = savedReadingSchema.parse(JSON.parse(row.answer)); } catch { return; }
  const answer: SavedConfirmation = { clarity: saved.clarity, wrongDocument: saved.problems.includes('wrong_document'), dates: compareDates(saved.dates, input.answers) };
  const { error } = await supabaseAdmin.from('ai_activity_log').insert({
    id: input.submissionKey, user_account_id: viewer.accountId, role: viewer.role, customer_id: input.customerId,
    question: `Dates confirmed by the customer: ${input.documentCode}`, answer: JSON.stringify(answer), answer_kind: FILE_READ_CONFIRMED,
    sources: [`ai_activity_log: ${input.readingKey}`], model: null,
  });
  if (error && error.code !== '23505') console.error('Could not log the confirmed dates');
}
