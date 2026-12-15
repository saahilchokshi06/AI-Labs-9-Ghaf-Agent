import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { customerIdSchema } from './accounts';
import { shareableSlot } from './businesses';
import { safeFileName, sniffFileType } from './documents';
import type { ReviewRow } from './review';

export interface ShareTarget { customerId:string; nickname:string; businessType:string; slot:number; row:ReviewRow }
const selection=z.object({customerId:customerIdSchema,documentCode:z.string().regex(/^[A-Z]{2,3}$/)}).strict();
export const getShareTargets=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator(d=>selection.parse(d)).handler(async({data,context}):Promise<ShareTarget[]>=>{
  const {requireCustomer}=await import('./viewer.server');const viewer=await requireCustomer(context,data.customerId);
  const {loadBusinesses}=await import('./businesses.server');const businesses=await loadBusinesses(context.userId);
  const {buildDocumentSlots}=await import('./documents.server');const {buildCustomerReview}=await import('./review.server');
  const targets=await Promise.all((viewer.businessIds??[]).filter(id=>id!==data.customerId).slice(0,20).map(async id=>{
    const docs=await buildDocumentSlots(id);const candidates=docs.slots.filter(s=>shareableSlot(s,data.documentCode));
    if(!candidates.length) return [];
    const review=await buildCustomerReview(id);const row=review.rows.find(r=>r.document_code===data.documentCode);const business=businesses.find(b=>b.customerId===id);
    if(!row||!business) return [];
    return candidates.map(s=>({customerId:id,nickname:business.nickname,businessType:business.businessType,slot:s.slot,row}));
  }));
  return targets.flat();
});
export const registerSharedUpload=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>selection.extend({sourceCustomerId:customerIdSchema,sourceUploadId:z.uuid(),slot:z.number().int().min(1).max(20),submissionKey:z.uuid()}).strict().parse(d)).handler(async({data,context})=>{
  const {requireCustomer}=await import('./viewer.server');await requireCustomer(context,data.customerId);await requireCustomer(context,data.sourceCustomerId);
  if(data.customerId===data.sourceCustomerId) throw new Error('Choose another business.');
  const {buildDocumentSlots}=await import('./documents.server');
  const source=await buildDocumentSlots(data.sourceCustomerId);const sourceSlot=source.slots.find(s=>s.latest?.id===data.sourceUploadId&&s.documentCode===data.documentCode);
  const sourceRow=source.history.find(h=>h.id===data.sourceUploadId&&h.document_code===data.documentCode);
  if(!sourceSlot||!sourceRow) throw new Error('Source file unavailable.');
  const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
  const {data:prior}=await supabaseAdmin.from('document_uploads').select('id').eq('submission_key',data.submissionKey).maybeSingle();
  if(!prior){const target=await buildDocumentSlots(data.customerId);if(!target.slots.some(s=>s.slot===data.slot&&shareableSlot(s,data.documentCode))) throw new Error('This business no longer needs this file.');}
  const path=`${data.customerId}/${data.documentCode}/${data.slot}/${data.submissionKey}-shared-${safeFileName(sourceRow.file_name)}`;
  if(!prior){
    const {data:blob,error}=await supabaseAdmin.storage.from('customer-documents').download(sourceRow.file_path);
    if(error||!blob||!blob.size||blob.size>10*1024*1024) throw new Error('Source file unavailable.');
    const mime=sniffFileType(new Uint8Array(await blob.arrayBuffer()));if(!mime) throw new Error('Please send a PDF or a photo.');
    const {error:copyError}=await supabaseAdmin.storage.from('customer-documents').upload(path,blob,{contentType:mime,upsert:false});
    if(copyError&&!/exists|Duplicate/i.test(copyError.message)) throw new Error('Could not copy the file. Try again.');
  }
  const {registerVerifiedUpload}=await import('./documents-write.server');
  const uploaded = await registerVerifiedUpload({...data,path,fileName:sourceRow.file_name},context.userId,true);
  const { data: provenance, error: provenanceError } = await supabaseAdmin.from('document_uploads').select('source_upload_id').eq('id',uploaded.id).single();
  if (provenanceError || (provenance.source_upload_id && provenance.source_upload_id !== sourceRow.id)) throw new Error('Invalid shared upload retry.');
  if (!provenance.source_upload_id) {
    const { data: linked, error: linkError } = await supabaseAdmin.from('document_uploads').update({source_upload_id:sourceRow.id}).eq('id',uploaded.id).is('source_upload_id',null).select('id').maybeSingle();
    if (linkError) throw new Error('Could not link the shared file. Try again.');
    if (!linked) {
      const { data: replay } = await supabaseAdmin.from('document_uploads').select('source_upload_id').eq('id',uploaded.id).single();
      if (replay?.source_upload_id !== sourceRow.id) throw new Error('Invalid shared upload retry.');
    }
  }
  if(sourceRow.submission_key){const {error:sourceTicketError}=await supabaseAdmin.rpc('ensure_shared_upload_ticket',{p_key:sourceRow.submission_key});if(sourceTicketError) throw new Error('Could not link source ticket. Try again.');}
  return uploaded;
});