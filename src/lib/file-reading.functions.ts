import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { customerIdSchema } from './accounts';
import { MAX_READ_BYTES, PROBLEMS, type FileReading } from './file-reading';
import { splitReview } from './review';

const inputSchema = z.object({
  customerId: customerIdSchema, documentCode: z.string().regex(/^[A-Z]{2,3}$/), readingKey: z.uuid(), lang: z.enum(['en', 'ar']),
  /** Set when the photo check on the device already found a problem: the file is not sent. */
  problems: z.array(z.enum(PROBLEMS)).max(PROBLEMS.length).default([]),
  base64: z.string().max(Math.ceil(MAX_READ_BYTES * 4 / 3) + 4).regex(/^[A-Za-z0-9+/]*={0,2}$/).nullable(),
}).strict().refine((d) => d.problems.length > 0 || Boolean(d.base64), 'No file.');

/** Checks that an uploaded file is clear and reads its dates. Runs before the customer sends the document. */
export const readUploadedFile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => inputSchema.parse(input))
  .handler(async ({ data, context }): Promise<FileReading> => {
    const { requireCustomer } = await import('./viewer.server');
    const viewer = await requireCustomer(context, data.customerId);
    const { buildCustomerReview } = await import('./review.server');
    const review = await buildCustomerReview(data.customerId);
    const row = splitReview(review.rows).toSend.find((r) => r.document_code === data.documentCode);
    if (!review.unlocked || !row) throw new Error('This document is not on your checklist.');
    const { logUnclear, readFile } = await import('./file-reading.server');
    const reading: FileReading = data.problems.length
      ? { status: 'read', clarity: 'unreadable', problems: data.problems, dates: {} }
      : await readFile(viewer, { ...data, base64: data.base64 ?? '', documentType: row.document_type ?? data.documentCode, rule: row.rule });
    if (reading.status === 'read' && reading.clarity === 'unreadable') await logUnclear({ ...data, rule: row.rule });
    return reading;
  });
