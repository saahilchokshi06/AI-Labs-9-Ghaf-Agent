import { describe, expect, it } from 'vitest';
import { checkAnswer, saysDecision, stopRule } from '@/lib/ai-assist';
import { addDays, formatDay, freeTimesFor, holidayName, isBookableSlot, isWorkingDay, slotAt, slotParts } from '@/lib/callback-slots';
import { customerNumbers, getReply, maskIdNumbers, mentionsOtherCustomer } from '@/lib/chat';
import { evaluateEligibility, type Profile } from '@/lib/checklist';
import { isExceptionRequest } from '@/lib/review';
import { issuedCutoff } from '@/lib/resolution';
import { dubaiDateTime } from '@/lib/review-dates';
import { addWorkingHours } from '@/lib/working-hours';

describe('Dubai dates', () => {
  it('shows stored times on the Dubai clock', () => expect(dubaiDateTime('2026-12-16T20:30:00Z')).toBe('2026-12-17 00:30'));
  it('counts months the same way in a message as in the check', () => expect(issuedCutoff('3 months for a utility bill', '2027-05-31')).toBe('2027-02-28'));
});

describe('UAE holidays', () => {
  it('has no calls on 2 Dec, 3 Dec and 1 Jan, in any year', () => {
    for (const d of ['2026-12-02', '2026-12-03', '2027-12-02', '2027-01-01']) expect(isWorkingDay(d), d).toBe(false);
    expect(isWorkingDay('2026-12-04')).toBe(true);
    expect(isBookableSlot(slotAt('2027-01-01', '10:00'), new Date('2026-12-16T08:00:00Z'))).toBe(false);
    expect(isBookableSlot(slotAt('2026-12-31', '10:00'), new Date('2026-12-16T08:00:00Z'))).toBe(true);
  });
  it('never suggests a holiday to a customer', () => {
    const times = freeTimesFor('SO-01', [], 1, '2027-01-01', new Date('2026-12-16T08:00:00Z'), null);
    expect(times.length).toBeGreaterThan(0);
    expect(slotParts(times[0]!)!.day).toBe('2027-01-04');
  });
  it('names the holiday in both languages', () => {
    expect(holidayName('2027-01-01', 'en')).toBe("New Year's Day");
    expect(holidayName('2026-12-02', 'ar')).toBe('عيد الاتحاد');
    expect(holidayName(addDays('2027-01-01', 1), 'en')).toBeNull();
    expect(formatDay('2027-01-01', 'en')).toBe('Fri 1 Jan');
  });
  it('leaves the 72-hour count on Monday to Friday (Doc07 s4)', () => {
    expect(addWorkingHours(new Date('2026-12-01T08:00:00Z'), 24).toISOString()).toBe('2026-12-02T08:00:00.000Z');
  });
});

describe('industries (Doc07 s2.3)', () => {
  const profile = { country_incorporated: 'AE', business_type: 'Other', owned_outside_uae: false, owner_countries: [], holds_financial_licence: false, sanctioned_links: ['none'], owners_25pct: 1, account_operators: 1, holds_bank_account: false } as unknown as Profile;
  const run = (sectors: string[], list: [string, string][]) => evaluateEligibility({ ...profile, sectors }, new Map([['AE', 'A']]), new Map(list));
  it('sends a sector that is missing from our list to a person', () => {
    expect(run(['tobacco'], [])).toEqual({ kind: 'referral', reasons: ['industry_not_listed'] });
    expect(run(['crypto_mining'], [['Tobacco and vaping products', 'Higher risk']])).toEqual({ kind: 'referral', reasons: ['industry_not_listed'] });
  });
  it('keeps a business on neither list on the standard conditions', () => expect(run(['none'], []).kind).toBe('checklist'));
});

describe('staff AI: only a person decides', () => {
  const facts = JSON.stringify({ valid_rule: "Approved by the firm's board" });
  it.each(['Your trade license is approved.', 'We have accepted the document.', 'The file was rejected.', 'It was refused yesterday.', 'We can offer a discount.', 'This is not acceptable.',
    'تم قبول المستند.', 'تمت الموافقة على الطلب.', 'تم رفض الملف.', 'المستند مرفوض.', 'نقدم لكم خصمًا.', 'تم اعتماد المستند.', 'سنقبل المستند.', 'سنقبل، ثم نراجع.', 'المستند مقبول.'])('blocks: %s', (a) => {
    expect(saysDecision(a)).toBe(true);
    expect(checkAnswer(a, facts, [], [], [])).toBe(false);
  });
  it.each(["Send the policy approved by the firm's board.", 'Please send a clear copy of every page.', 'A person at Ghaf Bank decides.',
    'أرسل ترجمة معتمدة.', 'أرسل المستند قبل انتهاء المراجعة.', 'أرسل نسخة تتوافق مع القاعدة.', 'لا مراجعات في المستقبل.', 'سياسة معتمدة من مجلس الإدارة.', 'يعتمد ذلك على نوع المستند.'])('lets through: %s', (a) => {
    expect(saysDecision(a)).toBe(false);
  });
  it.each(['Is this a bot?', 'Are you a bot?', 'are you an AI', 'Am I talking to a real person?', 'Is this a human?', 'هل أنت روبوت؟', 'هل هذا روبوت؟', 'هل أتحدث مع شخص؟', 'هل أنت آلي؟', 'هل أتكلم مع إنسان؟', 'هل أنت ذكاء اصطناعي؟'])('says it is AI: %s', (q) => expect(stopRule(q)).toBe('person'));
  it.each(['Is this a person review ticket?', 'Why does a person decide?', 'Is this document still valid?', 'من هو شخص الاتصال؟'])('is not asking who answers: %s', (q) => expect(stopRule(q)).not.toBe('person'));
});

describe('Nabat', () => {
  const own = (text: string) => mentionsOtherCustomer(text, 'CU-00436', 'Oasis Palm Foods LLC');
  it('does not read "limited" alone as a company', () => {
    for (const t of ['I have limited time', 'Is this offer for a limited time?', 'Limited time only']) expect(own(t), t).toBe(false);
    expect(own('What about Falcon Trading Limited?')).toBe(true);
    expect(own('what about falcon trading limited')).toBe(true);
  });
  it('catches another customer number without CU-', () => {
    for (const t of ['What about customer 00435?', 'customer number 435', 'status of 00435 please', 'cu 00435', 'CU00435', 'ما حالة العميل ٠٠٤٣٥؟']) expect(own(t), t).toBe(true);
  });
  it('leaves their own number, phones, prices and years alone', () => {
    for (const t of ['customer 00436', 'my number is 00436', 'call +971 50 123 4567', 'call 0501234567', 'AED 25,000 and 2,500', 'since 2025', 'passport N1234567']) expect(own(t), t).toBe(false);
    expect(customerNumbers('CU-00436')).toEqual(['00436']);
  });
  it('hands over a request for more time, not every "later" or "deadline"', () => {
    for (const t of ['Can I send it later?', 'Extend the deadline', 'Can you move the deadline?', 'Can I upload it after the deadline?', 'I need an exception', 'Can I get extra time?', 'أحتاج مهلة', 'هل يمكن تمديد المهلة؟', 'هل يمكنني إرسال المستند لاحقًا؟']) expect(isExceptionRequest(t), t).toBe(true);
    for (const t of ['What is the deadline?', 'Can you call me later?', 'I will read it later', 'When is the deadline for my review?', 'ما هي المهلة؟']) expect(isExceptionRequest(t), t).toBe(false);
  });
  it('never repeats the customer’s words', () => {
    const said = 'my passport is N1234567 ok';
    for (const lang of ['en', 'ar'] as const) {
      expect(getReply('free_text', said, { lang, toSend: 1, sent: 0, held: 0 })).not.toContain('N1234567');
      expect(getReply('free_text', said, { lang, toSend: 1, sent: 0, held: 0, audience: 'public' })).not.toContain('N1234567');
    }
  });
  it('keeps only the last 4 characters of an ID in a call question', () => {
    expect(maskIdNumbers('Passport N1234567, ID 784-1990-1234567-1, phone 0501234567')).toBe('Passport ••••4567, ID ••••5671, phone 0501234567');
  });
});
