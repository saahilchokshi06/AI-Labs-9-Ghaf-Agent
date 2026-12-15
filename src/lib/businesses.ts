import { z } from 'zod';
import { customerIdSchema } from './accounts';
import type { DocumentSlot } from './documents';
import type { Viewer } from './accounts';
import { answersComplete, requirements, type CheckAnswers, type DocumentRule } from './document-check';

export const nicknameSchema = z.string().trim().min(1).max(80);
export function canAccessBusiness(viewer: Viewer | null, customerId: string): boolean {
  return viewer?.role === 'customer' && !!viewer.businessIds?.includes(customerId);
}
export const businessSearch = (s: Record<string, unknown>): { business?: string } =>
  typeof s['business'] === 'string' ? { business: s['business'] } : {};
export const businessInput = z.object({ customerId: customerIdSchema, eventKey: z.uuid() }).strict();
export type BusinessStatus = 'progress' | 'with_us' | 'nothing' | 'complete' | 'profile' | 'referral';
export interface BusinessCard { customerId: string; nickname: string; businessType: string; toSend: number | null; status: BusinessStatus }
export function isSentBusinessSlot(slot: DocumentSlot): boolean {
  return slot.held || (!!slot.latest && slot.latest.reviewStatus !== 'requested');
}
export function requestedDocumentCounts(slots: DocumentSlot[]) {
  const asked=slots.filter(s=>!s.held);
  const sent=asked.filter(isSentBusinessSlot).length;
  return {total:asked.length,sent,remaining:asked.length-sent,held:slots.filter(s=>s.held).length};
}
export function businessSummary(slots: DocumentSlot[], unlocked: boolean, referral: boolean, complete: boolean): Pick<BusinessCard, 'toSend' | 'status'> {
  if (!unlocked) return { toSend: null, status: 'profile' };
  if (referral) return { toSend: null, status: 'referral' };
  const asked = slots.filter(s => !s.held);
  const {remaining} = requestedDocumentCounts(slots);
  return { toSend: remaining, status: complete ? 'complete' : !asked.length ? 'nothing' : !remaining ? 'with_us' : 'progress' };
}
export function sortBusinesses<T extends Pick<BusinessCard, 'customerId' | 'toSend'>>(rows: T[]): T[] {
  return [...rows].sort((a,b) => (b.toSend ?? -1) - (a.toSend ?? -1) || a.customerId.localeCompare(b.customerId));
}
export function shareableSlot(s: DocumentSlot, code: string): boolean {
  return s.documentCode === code && !s.held && !isSentBusinessSlot(s) && (!s.latest || s.latest.canReplace);
}
/** Dates/language describe the same file; company confirmations must be answered separately. */
export function sharedFileAnswers(rule: DocumentRule|null, source: CheckAnswers): CheckAnswers|null {
  const copied={...source,confirmations:{}};
  const req=requirements(rule,copied);
  return req.supported && req.confirmations.length===0 && answersComplete(rule,copied) ? copied : null;
}