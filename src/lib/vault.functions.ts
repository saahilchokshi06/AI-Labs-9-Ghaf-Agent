import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { DEMO_VAULT_PIN } from '@/lib/vault-pin';
import { customerIdSchema } from './accounts';
import { judgeVaultTry, randomVaultCode, type VaultVerdict } from './vault-code';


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

/** A verified code opens the vault for one hour. */
async function requireOpenVault(customerId: string, challengeId: string): Promise<void> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: challenge } = await supabaseAdmin
    .from('vault_otp_codes')
    .select('id, used_at')
    .eq('id', challengeId)
    .eq('customer_id', customerId)
    .not('used_at', 'is', null)
    .maybeSingle();
  if (!challenge || !challenge.used_at || Date.now() - new Date(challenge.used_at).getTime() > 60 * 60_000) {
    throw new Error('Vault session expired. Please verify again.');
  }
}

/** Access log rows: 'email_otp' (or 'demo_pin' in the demo build) for opening the vault, 'view:TL' / 'download:TL' for one document. */
async function logVaultAccess(customerId: string, method: string): Promise<VaultAccessEntry> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const viewedAt = new Date().toISOString();
  const { data: row } = await supabaseAdmin.from('vault_access_log')
    .insert({ customer_id: customerId, auth_method: method, viewed_at: viewedAt }).select('id').maybeSingle();
  return { id: row?.id ?? `${method}-${viewedAt}`, auth_method: method, viewed_at: viewedAt };
}

const vaultDocInput = (d: unknown) =>
  z.object({ customerId: customerIdSchema, challengeId: z.uuid(), documentCode: z.string().regex(/^[A-Z0-9_]{2,12}$/) }).strict().parse(d);

/** The file behind a held document, or 'sample' when Ghaf holds it but this prototype has no copy of the file. */
export type VaultPreview =
  | { kind: 'file'; url: string; mimeType: string; fileName: string; logged: VaultAccessEntry }
  | { kind: 'sample'; business: string | null; person: string | null; issued: string | null; logged: VaultAccessEntry };

/** Open one held document. Needs a verified vault code; every view is logged. */
export const getVaultDocumentPreview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(vaultDocInput)
  .handler(async ({ data, context }): Promise<VaultPreview> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    await requireOpenVault(data.customerId, data.challengeId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: held } = await supabaseAdmin.from('periodic_review').select('document_code, held_issue_date')
      .eq('customer_id', data.customerId).eq('document_code', data.documentCode).eq('ghaf_holds_document', 'Yes').limit(1);
    if (!held?.length) throw new Error('This document is not in your vault.');
    const { buildDocumentSlots, signedPreviewUrl } = await import('./documents.server');
    const { slots, history } = await buildDocumentSlots(data.customerId);
    const latest = slots.find((s) => s.documentCode === data.documentCode && s.latest)?.latest;
    const row = latest ? history.find((h) => h.id === latest.id) : undefined;
    const logged = await logVaultAccess(data.customerId, `view:${data.documentCode}`);
    if (!latest || !row) {
      const { loadProfile } = await import('./review.server');
      const profile = await loadProfile(data.customerId);
      return { kind: 'sample', business: profile?.legal_name ?? null, person: profile?.full_name ?? null, issued: held[0]?.held_issue_date ?? null, logged };
    }
    return { kind: 'file', url: await signedPreviewUrl(row.file_path), mimeType: row.mime_type, fileName: row.file_name, logged };
  });

/** Record a download from the vault. */
export const logVaultDownload = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(vaultDocInput)
  .handler(async ({ data, context }): Promise<VaultAccessEntry> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    await requireOpenVault(data.customerId, data.challengeId);
    return logVaultAccess(data.customerId, `download:${data.documentCode}`);
  });

export interface VaultAccessEntry {
  id: string;
  auth_method: string;
  viewed_at: string;
}

/** Every try at a code is one access-log row, 'try:<challenge id>'. It is counted here and left out of the customer's visit list. */
const tryMethod = (challengeId: string) => `try:${challengeId}`;

/** Create a one-time code for the Vault. previewCode is shown in-app because email sending is not connected; the demo build uses its fixed PIN. */
export const requestVaultOtp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ challengeId: string; previewCode: string; expiresAt: string }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const code = DEMO_VAULT_PIN ?? randomVaultCode();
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

/** Check the one-time code and log vault access. Five wrong tries lock the code, even for the right answer afterwards. */
export const verifyVaultOtp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      challengeId: z.uuid(),
      code: z.string().regex(/^\d{4,6}$/),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }): Promise<VaultVerdict> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: challenge, error } = await supabaseAdmin
      .from('vault_otp_codes')
      .select('id, customer_id, code_hash, expires_at, used_at')
      .eq('id', data.challengeId)
      .eq('customer_id', data.customerId)
      .maybeSingle();
    if (error || !challenge) throw new Error('Invalid verification code.');
    if (challenge.used_at || new Date(challenge.expires_at).getTime() < Date.now()) return { status: 'expired' };
    const now = new Date().toISOString();
    // The try is saved before it is judged, so many tries sent at once still count one by one.
    const { error: tryError } = await supabaseAdmin.from('vault_access_log').insert({ customer_id: data.customerId, auth_method: tryMethod(challenge.id), viewed_at: now });
    const { data: tries, error: countError } = await supabaseAdmin.from('vault_access_log').select('id').eq('customer_id', data.customerId).eq('auth_method', tryMethod(challenge.id));
    if (tryError || countError || !tries) throw new Error('Could not check the code.');
    const verdict = judgeVaultTry(tries.length, (await sha256Hex(`${data.customerId}:${data.code}`)) === challenge.code_hash);
    if (verdict.status !== 'open') return verdict;
    await supabaseAdmin.from('vault_otp_codes').update({ used_at: now }).eq('id', challenge.id);
    await supabaseAdmin.from('vault_access_log').insert({
      customer_id: data.customerId,
      auth_method: DEMO_VAULT_PIN ? 'demo_pin' : 'email_otp',
      viewed_at: now,
    });
    return verdict;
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
    await requireOpenVault(data.customerId, data.challengeId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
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
        .not('auth_method', 'like', 'try:%')
        .order('viewed_at', { ascending: false })
        .limit(20),
    ]);
    if (dErr || lErr) throw new Error('Could not load vault.');
    return {
      documents: (docs ?? []) as VaultDocument[],
      accessLog: (logs ?? []) as VaultAccessEntry[],
    };
  });