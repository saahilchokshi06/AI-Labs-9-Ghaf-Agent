import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { buildDocumentSlots } from './documents.server';
import { countPdfPages, sniffFileType } from './documents';
import { logBusinessAction } from './businesses.server';

export interface UploadInput { customerId:string; documentCode:string; slot:number; submissionKey:string; path:string; fileName:string }
/** Caller verifies membership before entering this shared normal/copy upload seam. */
export async function registerVerifiedUpload(data:UploadInput,userId:string,_shared=false):Promise<{id:string}> {
  if(!data.path.startsWith(`${data.customerId}/${data.documentCode}/${data.slot}/`)||data.path.includes('..')) throw new Error('Invalid file location.');
  const {data:prior,error:priorError}=await supabaseAdmin.from('document_uploads').select('id,customer_id,document_code,slot,file_path').eq('submission_key',data.submissionKey).maybeSingle();
  if(priorError) throw new Error('Could not check upload.');
  if(prior&&(prior.customer_id!==data.customerId||prior.document_code!==data.documentCode||prior.slot!==data.slot||prior.file_path!==data.path)) throw new Error('Invalid retry.');
  if(!prior){
    const {slots}=await buildDocumentSlots(data.customerId);
    const target=slots.find(s=>s.documentCode===data.documentCode&&s.slot===data.slot&&!s.held);
    const reject=async(message:string):Promise<never>=>{await supabaseAdmin.storage.from('customer-documents').remove([data.path]);throw new Error(message);};
    if(!target) return reject('This document is not on your checklist.');
    if(target.latest&&!target.latest.canReplace) return reject('A service officer is already checking this document.');
    const {data:check}=await supabaseAdmin.from('document_check_log').select('customer_id,document_code').eq('submission_key',data.submissionKey).maybeSingle();
    if(!check||check.customer_id!==data.customerId||check.document_code!==data.documentCode) return reject('Check the document before sending it.');
    const {data:blob,error}=await supabaseAdmin.storage.from('customer-documents').download(data.path);
    if(error||!blob) throw new Error('The file did not arrive.');
    if(blob.size>10*1024*1024||!blob.size) return reject('Files can be up to 10 MB.');
    const bytes=new Uint8Array(await blob.arrayBuffer());const mime=sniffFileType(bytes);
    if(!mime) return reject('Please send a PDF or a photo.');
    const {error:insertError}=await supabaseAdmin.from('document_uploads').insert({customer_id:data.customerId,document_code:data.documentCode,slot:data.slot,file_path:data.path,file_name:data.fileName,mime_type:mime,size_bytes:blob.size,page_count:mime==='application/pdf'?countPdfPages(bytes):1,submission_key:data.submissionKey,replaces_document_id:target.latest?.id??null});
    if(insertError&&insertError.code!=='23505') throw new Error('Could not save the file.');
  }
  const {data:row,error}=await supabaseAdmin.from('document_uploads').select('id,customer_id,document_code,slot,file_path').eq('submission_key',data.submissionKey).single();
  if(error||!row||row.customer_id!==data.customerId||row.document_code!==data.documentCode||row.slot!==data.slot||row.file_path!==data.path) throw new Error('Could not save the file.');
  const {error:messagesError}=await supabaseAdmin.from('ticket_messages').update({resolved_at:new Date().toISOString()}).eq('customer_id',data.customerId).eq('document_code',data.documentCode).is('resolved_at',null);
  if(messagesError) throw new Error('Could not update messages.');
  const {error:ticketError}=await supabaseAdmin.rpc('register_document_ticket',{p_upload:row.id});
  if(ticketError) throw new Error('Could not save the ticket.');
  await logBusinessAction(userId,data.customerId,'upload',data.submissionKey);
  return {id:row.id};
}