import { isSentBusinessSlot } from './businesses';
import type { DocumentSlot } from './documents';
import type { Lang } from './i18n';
import { canSendReminder, type ReminderEntry } from './reminders';

export type ReminderTone = 'friendly' | 'formal';

export interface ReminderEmailInput {
  name: string | null;
  business: string;
  customerId: string;
  /** Only documents still to send: the name, and the date rule as one sentence when there is one. */
  documents: { name: string; rule: string | null }[];
  sent: number;
  total: number;
  /** False for a new application. */
  inReview: boolean;
}

/**
 * A reminder from a fixed template, not from AI. It follows Doc06: what it is about, how far the customer got and how to
 * return (A3), how to stop it (A4), no promise of acceptance (A8), and what to do next (B7).
 */
export function buildReminderEmail(d: ReminderEmailInput, tone: ReminderTone, lang: Lang): { subject: string; body: string } {
  const n = d.documents.length, friendly = tone === 'friendly';
  const list = d.documents.map((x) => `- ${x.name}${x.rule ? `: ${x.rule}` : ''}`).join('\n');
  if (lang === 'ar') {
    const about = d.inReview ? 'المراجعة الدورية' : 'الطلب المقدّم';
    return {
      subject: friendly ? `تذكير: مستندات متبقية (${n})` : `بنك الغاف: مستندات مطلوبة (${n})`,
      body: [
        friendly ? `مرحباً${d.name ? ` ${d.name}` : ''}،` : d.name ? `السيد/السيدة ${d.name}،` : 'تحية طيبة،',
        friendly
          ? `نذكّرك بخصوص ${about} لشركة ${d.business} (${d.customerId}). وصلنا ${d.sent} من ${d.total} من المستندات. ما زلنا نحتاج إلى:`
          : `نكتب إليكم بخصوص ${about} لشركة ${d.business} (${d.customerId}). استلمنا ${d.sent} من ${d.total} من المستندات المطلوبة. يرجى إرسال ما يلي:`,
        list,
        'لإرسالها، سجّل الدخول إلى بنك الغاف وافتح «الخزنة». إذا كان لديك سؤال، يمكنك حجز مكالمة أو طلب التحدث إلى شخص.',
        'يفحص شخص في بنك الغاف كل مستند.',
        'لإيقاف رسائل التذكير: افتح «نظرة عامة»، ثم «تفضيلات التذكير»، واختر «داخل التطبيق فقط».',
        friendly ? 'شكراً لك،\nبنك الغاف' : 'مع التقدير،\nبنك الغاف',
      ].join('\n\n'),
    };
  }
  const about = d.inReview ? 'periodic review' : 'application', docs = n === 1 ? 'document' : 'documents';
  return {
    subject: friendly ? `Reminder: ${n} ${docs} left to send` : `Ghaf Bank ${about}: ${n} ${docs} outstanding`,
    body: [
      friendly ? `Hello${d.name ? ` ${d.name}` : ''},` : d.name ? `Dear ${d.name},` : 'Dear customer,',
      friendly
        ? `A quick reminder about the ${about} for ${d.business} (${d.customerId}). You have sent ${d.sent} of ${d.total} documents. Here is what is left:`
        : `We are writing about the ${about} for ${d.business} (${d.customerId}). We have received ${d.sent} of the ${d.total} documents we asked for. Please send the following:`,
      list,
      'To send them, sign in to Ghaf Bank and open your Vault. If you have a question, you can book a call or ask for a person.',
      'A person at Ghaf Bank checks every document.',
      'To stop reminder emails, open Overview, then Reminder preferences, and choose "In-app only".',
      friendly ? 'Thank you,\nGhaf Bank' : 'Kind regards,\nGhaf Bank',
    ].join('\n\n'),
  };
}

/** What a reminder asks for: files never sent, files an officer asked for again, and files the check sent back for a fix. Never a held document. */
export function stillToSend(s: DocumentSlot): boolean {
  return !s.held && (!isSentBusinessSlot(s) || (s.latest?.outcome === 'fix' && s.latest.reviewStatus === 'waiting'));
}

/** Doc06 A2 for emails: one a week, three for one review. Notices inside the app are not emails, so they do not count here. */
export function canEmailReminder(rows: (ReminderEntry & { channel: string; kind: string })[], nowMs = Date.now()) {
  const emails = rows.filter((r) => r.channel.startsWith('email') && r.kind !== 'vault_expiry_90d');
  return canSendReminder(emails.map((r) => ({ document_code: null, sent_at: r.sent_at })), null, nowMs);
}

const en = {
  title: 'Reminder email',
  body: 'A draft for the documents this customer still has to send.',
  template: 'Template · not written by AI',
  nothing: 'No reminder needed. This customer has no documents left to send.',
  tone: 'Tone', friendly: 'Friendly', formal: 'Formal',
  language: 'Language', en: 'English', ar: 'العربية',
  prefers: (lang: string) => `This customer chose ${lang} for messages.`,
  to: 'To', noEmail: 'No work email on file', subject: 'Subject', message: 'Message',
  edited: 'You changed this text.', resetText: 'Start from the template again',
  log: 'Log reminder (demo, not sent)', copy: 'Copy text', copied: 'Copied',
  logged: 'Logged on the customer’s record. No email was sent.',
  count: (n: number, last: string | null) => n === 0 ? 'No reminder emails so far. The limit is 3, one a week.' : `${n} of 3 reminder emails so far. Last one: ${last}.`,
  week: (next: string) => `One reminder a week. You can log the next one from ${next}.`,
  max: 'This customer has had 3 reminder emails. That is the limit.',
  optedOut: 'This customer chose in-app reminders only, so do not email a reminder.',
  decision: 'Take out words such as "approved", "accepted" or "rejected". A compliance officer decides, not an email.',
  error: 'Could not log the reminder. Please try again.', loadError: 'Could not load the reminder.',
};
const ar: typeof en = {
  title: 'رسالة تذكير',
  body: 'مسودة للمستندات التي ما زال على العميل إرسالها.',
  template: 'قالب جاهز · لم يكتبه الذكاء الاصطناعي',
  nothing: 'لا حاجة إلى تذكير. لم يبقَ على هذا العميل أي مستند.',
  tone: 'الأسلوب', friendly: 'ودّي', formal: 'رسمي',
  language: 'اللغة', en: 'English', ar: 'العربية',
  prefers: (lang: string) => `اختار هذا العميل ${lang} للرسائل.`,
  to: 'إلى', noEmail: 'لا يوجد بريد عمل مسجّل', subject: 'الموضوع', message: 'الرسالة',
  edited: 'عدّلت هذا النص.', resetText: 'العودة إلى القالب',
  log: 'تسجيل التذكير (تجريبي، لا يُرسل)', copy: 'نسخ النص', copied: 'تم النسخ',
  logged: 'تم التسجيل في سجل العميل. لم يُرسل أي بريد.',
  count: (n: number, last: string | null) => n === 0 ? 'لا توجد رسائل تذكير حتى الآن. الحد الأقصى 3، رسالة واحدة كل أسبوع.' : `رسائل التذكير حتى الآن: ${n} من 3. آخرها: ${last}.`,
  week: (next: string) => `رسالة تذكير واحدة كل أسبوع. يمكنك تسجيل التالية ابتداءً من ${next}.`,
  max: 'تلقّى هذا العميل 3 رسائل تذكير، وهذا هو الحد الأقصى.',
  optedOut: 'اختار هذا العميل التذكير داخل التطبيق فقط، فلا ترسل له بريد تذكير.',
  decision: 'احذف كلمات مثل «مقبول» أو «معتمد» أو «مرفوض». القرار لموظف الامتثال، لا للرسالة.',
  error: 'تعذّر تسجيل التذكير. يرجى المحاولة مرة أخرى.', loadError: 'تعذّر تحميل التذكير.',
};
export const REMINDER_EMAIL_STRINGS: Record<Lang, typeof en> = { en, ar };
