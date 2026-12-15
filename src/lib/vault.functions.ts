import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { customerIdSchema } from './accounts';


async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface VaultDocument {
  document_code: string;
  document_type: string | null;
  held_expiry_date: string | null;
  held_still_valid_and_current_at_review: string | null;
}

export interface VaultAccessEntry {
  id: string;
  auth_method: string;
  viewed_at: string;
}

/** Generate a 6-digit one-time code for the Vault. No email address is stored; previewCode is shown in-app because email sending is not connected. */
export const requestVaultOtp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ challengeId: string; previewCode: string; expiresAt: string }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await sha256Hex(`${data.customerId}:${code}`);
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    const { data: row, error } = await supabaseAdmin
      .from('vault_otp_codes')
      .insert({
        customer_id: data.customerId,
        code_hash: codeHash,
        expires_at: expiresAt,
      })
      .select('id')
      .single();
    if (error || !row) throw new Error('Could not create verification code.');
    return { challengeId: row.id, previewCode: code, expiresAt };
  });

/** Verify the 6-digit one-time code and log vault access. */
export const verifyVaultOtp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      challengeId: z.uuid(),
      code: z.string().regex(/^\d{6}$/),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }): Promise<{ verified: boolean }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: challenge, error } = await supabaseAdmin
      .from('vault_otp_codes')
      .select('id, customer_id, code_hash, expires_at, used_at')
      .eq('id', data.challengeId)
      .eq('customer_id', data.customerId)
      .maybeSingle();
    if (error || !challenge) throw new Error('Invalid verification code.');
    if (challenge.used_at) throw new Error('Code already used. Request a new code.');
    if (new Date(challenge.expires_at).getTime() < Date.now()) throw new Error('Code expired. Request a new code.');
    const expectedHash = await sha256Hex(`${data.customerId}:${data.code}`);
    if (expectedHash !== challenge.code_hash) throw new Error('Code does not match.');
    const now = new Date().toISOString();
    await supabaseAdmin.from('vault_otp_codes').update({ used_at: now }).eq('id', challenge.id);
    await supabaseAdmin.from('vault_access_log').insert({
      customer_id: data.customerId,
      auth_method: 'email_otp',
      viewed_at: now,
    });
    return { verified: true };
  });

/** Read held documents and access log only after a verified OTP challenge for this customer. Never selects industry_risk. */
export const getVaultData = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      challengeId: z.uuid(),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }): Promise<{ documents: VaultDocument[]; accessLog: VaultAccessEntry[] }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { loadProfile } = await import('./review.server'); const { profileUnlocked } = await import('./checklist');
    if (!profileUnlocked(await loadProfile(data.customerId))) throw new Error('Finish your profile first.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: challenge } = await supabaseAdmin
      .from('vault_otp_codes')
      .select('id, used_at')
      .eq('id', data.challengeId)
      .eq('customer_id', data.customerId)
      .not('used_at', 'is', null)
      .maybeSingle();
    if (!challenge || !challenge.used_at || Date.now() - new Date(challenge.used_at).getTime() > 60 * 60_000) {
      throw new Error('Vault session expired. Please verify again.');
    }
    const [{ data: docs, error: dErr }, { data: logs, error: lErr }] = await Promise.all([
      supabaseAdmin
        .from('periodic_review')
        .select('document_code, document_type, held_expiry_date, held_still_valid_and_current_at_review')
        .eq('customer_id', data.customerId)
        .eq('ghaf_holds_document', 'Yes')
        .order('document_code'),
      supabaseAdmin
        .from('vault_access_log')
        .select('id, auth_method, viewed_at')
        .eq('customer_id', data.customerId)
        .order('viewed_at', { ascending: false })
        .limit(20),
    ]);
    if (dErr || lErr) throw new Error('Could not load vault.');
    return {
      documents: (docs ?? []) as VaultDocument[],
      accessLog: (logs ?? []) as VaultAccessEntry[],
    };
  });