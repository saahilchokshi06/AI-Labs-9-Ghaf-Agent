import { addDays, addMonths, addYears, format, parseISO, subMonths, subYears } from 'date-fns';
import { requirements, type CheckAnswers, type DocumentRule } from './document-check';
import type { Lang } from './i18n';

/** Three made-up files a customer can try on the upload page. Every page is marked SAMPLE (see sample-document.ts). */
export const SAMPLE_KINDS = ['clear', 'blurry', 'expired'] as const;
export type SampleUploadKind = (typeof SAMPLE_KINDS)[number];

export interface SampleUpload {
  issued: string;
  expires: string | null;
  blurred: boolean;
  /** The dates printed on the page, filled in for the customer. The quick checks stay for them to answer. */
  answers: CheckAnswers;
}

/** The sample for one document rule, dated from `today` (Dubai). Null when there is none: a rule with no date cannot be out of date. */
export function sampleUpload(rule: DocumentRule | null, kind: SampleUploadKind, today: string): SampleUpload | null {
  const day = parseISO(today), ymd = (d: Date) => format(d, 'yyyy-MM-dd');
  const req = requirements(rule, { confirmations: {}, addressType: 'tenancy' });
  if (!req.supported) return null;
  const old = kind === 'expired', blurred = kind === 'blurry';
  if (req.address) {
    const issued = ymd(subMonths(day, old ? 13 : 6)), expires = ymd(old ? subMonths(day, 1) : addMonths(day, 6));
    return { issued, expires, blurred, answers: { confirmations: {}, addressType: 'tenancy', tenancyEnd: expires } };
  }
  if (req.dates.includes('expiryDate')) {
    const end = old ? addDays(day, -30) : addYears(day, 1), expires = ymd(end);
    return { issued: ymd(subYears(end, 2)), expires, blurred, answers: { confirmations: {}, expiryDate: expires } };
  }
  if (req.months !== null) {
    const issued = ymd(old ? subMonths(day, req.months + 1) : addDays(day, -14));
    return { issued, expires: null, blurred, answers: { confirmations: {}, issueDate: issued } };
  }
  return old ? null : { issued: ymd(addDays(day, -14)), expires: null, blurred, answers: { confirmations: {} } };
}

/** "Expired" only fits a document with an end date; the others are too old. */
export function sampleIsTooOld(rule: DocumentRule | null): boolean {
  const req = requirements(rule, { confirmations: {}, addressType: 'tenancy' });
  return !req.address && !req.dates.includes('expiryDate');
}

const en = {
  title: 'No file to hand? Try a sample',
  body: 'Made-up documents, marked SAMPLE. Use them to see how the check works.',
  clear: 'Clear and valid',
  blurry: 'Blurry',
  expired: 'Expired',
  tooOld: 'Issued too long ago',
  blurNote: 'The app does not check if a page is blurry. A service officer checks that.',
  filled: 'We filled in the dates printed on this sample.',
  nothingToFill: 'This sample is ready. Answer the quick checks below.',
  error: 'We could not make the sample. Please add your own file.',
};
const ar: typeof en = {
  title: 'لا يوجد لديك ملف الآن؟ جرّب نموذجاً',
  body: 'مستندات غير حقيقية تحمل كلمة «نموذج». استخدمها لترى كيف يعمل الفحص.',
  clear: 'واضح وساري المفعول',
  blurry: 'غير واضح',
  expired: 'منتهي الصلاحية',
  tooOld: 'صادر منذ مدة طويلة',
  blurNote: 'لا يتحقق التطبيق من وضوح الصفحة. يتحقق موظف الخدمة من ذلك.',
  filled: 'أدخلنا لك التواريخ المطبوعة على هذا النموذج.',
  nothingToFill: 'النموذج جاهز. أجب عن الفحوصات السريعة أدناه.',
  error: 'تعذّر إنشاء النموذج. يرجى إضافة ملفك.',
};
export const SAMPLE_UPLOAD_STRINGS: Record<Lang, typeof en> = { en, ar };
