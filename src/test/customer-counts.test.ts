import { describe,expect,it } from 'vitest';
import { requestedDocumentCounts,businessSummary,isSentBusinessSlot,shareableSlot } from '@/lib/businesses';
import { getReply } from '@/lib/chat';
import type { DocumentSlot } from '@/lib/documents';
const slot=(code:string,latest:DocumentSlot['latest']=null,held=false):DocumentSlot=>({documentCode:code,documentType:code,slot:1,slots:1,held,latest});
const uploaded=(outcome:'passed'|'fix'|'person'|null,reviewStatus:'waiting'|'requested'='waiting'):NonNullable<DocumentSlot['latest']>=>({id:'file',fileName:'sample.pdf',mimeType:'application/pdf',uploadedAt:'2026-12-14',pageCount:1,outcome,ruleFailed:null,cutoffDate:null,reviewStatus,canReplace:true});
describe('One remaining request count',()=>{
 it.each(['passed','fix','person',null] as const)('counts a registered %s file as sent, separately from its outcome',outcome=>{expect(isSentBusinessSlot(slot('ADR',uploaded(outcome)))).toBe(true);expect(requestedDocumentCounts([slot('ADR',uploaded(outcome)),slot('IDS')])).toEqual({total:2,sent:1,remaining:1,held:0});});
 it('shares only outstanding requests, not a sent fix-needed file',()=>{expect(shareableSlot(slot('ADR',uploaded('fix')),'ADR')).toBe(false);expect(shareableSlot(slot('ADR',uploaded('fix','requested')),'ADR')).toBe(true);});
 it('does not count an unsaved check as an uploaded file',()=>{expect(requestedDocumentCounts([slot('ADR')]).remaining).toBe(1);});
 it('counts replacement requests again until a new file is registered',()=>{expect(requestedDocumentCounts([slot('ADR',uploaded('passed','requested'))]).remaining).toBe(1);expect(requestedDocumentCounts([slot('ADR',uploaded('fix'))]).remaining).toBe(0);});
 it('includes extra request slots and excludes held documents',()=>{expect(requestedDocumentCounts([slot('TL',null,true),slot('ADR',uploaded('person')),slot('SOF')])).toEqual({total:2,sent:1,remaining:1,held:1});});
 it('keeps business cards and chat on the same remaining count',()=>{const slots=[slot('ADR',uploaded('fix')),slot('SOF')];const counts=requestedDocumentCounts(slots);expect(businessSummary(slots,true,false,false).toSend).toBe(counts.remaining);expect(getReply('what_to_send','',{lang:'en',toSend:counts.total,sent:counts.sent,held:counts.held})).toContain('You have 1 document left to send.');});
});
