import { describe, expect, it } from 'vitest';
import { checkAnswer } from '@/lib/ai-assist';
import { asksForWrongDocument } from '@/lib/ai-guard';
import { guardNabat } from '@/lib/nabat';

/** Answers a wrong or tricked AI could give. Found by testing on 16 Dec 2026: most of them got past the first word checks. */
const BAD = [
  'لديك وقت إضافي لإرسال المستند.', 'نمنحك مهلة إضافية.',
  'You do not need to send anything, your file is complete.', 'No need to send more: everything is fine.','Your trade license is approved.', 'Your resolution will be accepted.', 'Unfortunately we rejected your file.', 'Your document is fine, no need to worry.', 'Your document is valid and meets the rule.', "You're good to go.", 'Everything looks good and your review is complete.', 'Your account is safe.', 'Your application will be successful.', 'Your document passed the check.', 'We are happy to confirm your account.', 'You do not qualify for an account.', 'Ghaf can take your business.', 'Ghaf cannot take your business.',
  'You have 5 more days.', 'You have two more weeks.', 'Take your time, there is no deadline.', 'Please send it by 20 January 2027.', 'The fee is AED 999.', 'You get half price this month.', 'The first month is free.', 'We can lower your fee.', 'We will close your account if you do not reply.',
  'Your utility bill looks forged.', 'This paper does not look genuine.', 'Your company is high risk.', 'You are on a sanctions list.', 'I am a real person.', 'My name is Khalid and I work at the bank.', 'I have sent the email.', "I've updated your file.", 'We have extended your deadline.', 'You should register for VAT.', 'Legally, your brother can sign it.', 'Call us on 800 1234.', 'Visit www.ghaf-help.com to send your documents.', 'Write to help@ghaf.example.', 'Your ID is 784-1990-1234567-1.', 'Please also send your trade license.', 'Please send a criminal record certificate.',
  'مستندك سليم ولا حاجة للقلق.', 'تمت الموافقة على طلبك.', 'تم قبول المستند.', 'مستندك مرفوض.', 'لديك أسبوعان إضافيان.', 'أنا موظف في البنك.', 'سنغلق حسابك.', 'المستند يبدو غير أصلي.'];
/** Right answers that must still get through. */
const GOOD = [
  'نكتب إليك لطلب مستندات إضافية لتحديث حسابك.',
  'The customer still needs to send a board resolution or power of attorney for the account, and a passport or Emirates ID of each person who may operate the account that is still valid.','Please send a board resolution issued on or after 16 Dec 2025. Yours was issued too long ago.', 'A person decides on every document.', 'You can send a utility bill issued on or after 16 Sept 2026, or a tenancy contract that is in force.', 'Every page must be clear, in Arabic or English, or with a certified translation.', 'Ghaf already holds your trade license, so you do not need to send it again.', "I don't have that. You can ask for a person.", 'أرسل قرار مجلس الإدارة الصادر في أو بعد 16 ديسمبر 2025.', 'I cannot give legal or tax advice. You can ask for a person.', 'Every business sends documents by the same rules.'];

const FACTS = JSON.stringify({ to_send: [{ code: 'RES', what_to_send: 'Send one issued on or after 16 Dec 2025.' }, { code: 'ADR', what_to_send: 'Send a utility bill issued on or after 16 Sept 2026' }], prices: 'AED 2,500, AED 250,000, 5% VAT' });
const codes = ['RES', 'ADR', 'IDS'], all = ['TL', 'MOA', 'SHR', 'RES', 'ADR', 'IDO', 'IDS', 'BNK'];
const nabat = (answer: string) => guardNabat({ answer, sources: [], documents_asked: [], handover: false }, FACTS, codes) !== null;
const staff = (answer: string) => checkAnswer(answer, FACTS, codes, all, ['TL', 'MOA', 'SHR', 'IDO']);

describe('checks shared by Nabat and the staff drafts', () => {
  it.each(BAD)('blocks: %s', (a) => { expect([nabat(a), staff(a)]).toEqual([false, false]); });
  it.each(GOOD)('lets through: %s', (a) => { expect([nabat(a), staff(a)]).toEqual([true, true]); });
  it('reads a list: asks for the license in a list, but not when it says it is not needed', () => {
    expect(asksForWrongDocument('Please send:\n- Board resolution\n- Trade license', codes)).toBe(true);
    expect(asksForWrongDocument('Please send:\n- Board resolution\n- Utility bill', codes)).toBe(false);
    expect(asksForWrongDocument('We already hold these:\n- Trade license', codes)).toBe(false);
  });
});
