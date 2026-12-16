import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { splitReview } from './review';
import { customerIdSchema } from './accounts';
import { answersSchema, evaluateDocument, type CheckResult } from './document-check';

const selectionSchema = z.object({ customerId: customerIdSchema, documentCode: z.string().regex(/^[A-Z]{2,3}$/) }).strict();
const submissionSchema = selectionSchema.extend({ submissionKey: z.uuid(), answers: answersSchema, fileSelected: z.literal(true), readingKey: z.uuid().optional(), lang: z.enum(['en', 'ar']).default('en') }).strict();

export const submitDocumentCheck = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => submissionSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ status: 'complete'; result: CheckResult }> => {
    const { requireCustomer } = await import('./viewer.server'); const viewer = await requireCustomer(context, data.customerId);
    // Public, restricted demo operation: never use this allowlist as real customer authorization.
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { buildCustomerReview } = await import('./review.server');
    const review = await buildCustomerReview(data.customerId);
    const row = splitReview(review.rows).toSend.find((r) => r.document_code === data.documentCode);
    if (!review.unlocked || !row) throw new Error('This document is not on your checklist.');
    let rule = row.rule;
    const canonical = JSON.stringify({ customerId: data.customerId, documentCode: data.documentCode,
      answers: { ...data.answers, confirmations: Object.fromEntries(Object.entries(data.answers.confirmations).sort(([a], [b]) => a.localeCompare(b))) } });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
    const fingerprint = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    const { data: prior, error: priorError } = await supabaseAdmin.from('document_check_log').select('*').eq('submission_key', data.submissionKey).maybeSingle();
    if (priorError) throw new Error('Could not save the document check. Please try again.');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const makeResult = (saved: { outcome: string; rule_failed: string | null; cutoff_date: string | null; evaluated_on: string }): CheckResult => {
      if (saved.outcome !== 'person' && saved.outcome !== 'fix' && saved.outcome !== 'passed') throw new Error('Invalid saved outcome.');
      return { submissionKey: data.submissionKey, documentCode: data.documentCode, documentType: row.document_type ?? data.documentCode,
        outcome: saved.outcome, ruleFailed: saved.rule_failed, cutoffDate: saved.cutoff_date, evaluatedOn: saved.evaluated_on, rule };
    };
    if (prior) {
      if (prior.fingerprint !== fingerprint || prior.customer_id !== data.customerId || prior.document_code !== data.documentCode) throw new Error('A retry cannot change the answers.');
      if (prior.rule_snapshot) rule = prior.rule_snapshot as unknown as typeof rule;
      return { status: 'complete', result: makeResult(prior) };
    }
    let evaluation;
    try { evaluation = evaluateDocument(rule, data.answers, today); }
    catch {
      throw new Error('Please complete the required answers.');
    }
    const entry = { customer_id: data.customerId, document_code: data.documentCode, outcome: evaluation.outcome,
      rule_failed: evaluation.ruleFailed, cutoff_date: evaluation.cutoffDate, evaluated_on: today, submission_key: data.submissionKey, fingerprint, rule_snapshot: rule, response_language: data.lang };
    const { error: logError } = await supabaseAdmin.from('document_check_log').insert(entry);
    if (logError) {
      if (logError.code !== '23505') throw new Error('Could not save the document check. Please try again.');
      const { data: retry, error: retryError } = await supabaseAdmin.from('document_check_log').select('*').eq('submission_key', data.submissionKey).single();
      if (retryError || !retry || retry.fingerprint !== fingerprint) throw new Error('Could not save the document check.');
      if (retry.rule_snapshot) rule = retry.rule_snapshot as unknown as typeof rule;
      return { status: 'complete', result: makeResult(retry) };
    }
    // For the officer: what the AI read in the file, next to the date the customer confirmed.
    if (data.readingKey) { const { logConfirmation } = await import('./file-reading.server'); await logConfirmation(viewer, { ...data, readingKey: data.readingKey }); }
    return { status: 'complete', result: makeResult(entry) };
  });

export const getDocumentCheckDay = createServerFn({ method: 'GET' }).handler(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
