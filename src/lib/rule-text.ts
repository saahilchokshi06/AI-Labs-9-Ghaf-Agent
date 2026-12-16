import type { Lang } from './i18n';

/**
 * Arabic for the rule and reason texts. The tables hold them in English only, as fixed options
 * (VALID_RULE_OPTIONS and ISSUE_OPTIONS in document-setup.ts). Text we do not know stays in English: never guess a rule.
 */
const AR: Record<string, string> = {
  'Not expired': 'غير منتهي الصلاحية',
  'Not expired, with 30 days or more before it expires': 'غير منتهي الصلاحية، وباقٍ على انتهائه 30 يوماً أو أكثر',
  'A tenancy contract must be in force': 'يجب أن يكون عقد الإيجار ساري المفعول',
  "Approved by the firm's board": 'معتمد من مجلس إدارة الشركة',
  'All pages of each month': 'كل الصفحات لكل شهر',
  'Issued by the company register': 'صادر عن السجل التجاري',
  'Signed by the auditor': 'موقّع من مدقق الحسابات',
  'The latest version': 'أحدث نسخة',
  'The latest version with all amendments': 'أحدث نسخة مع كل التعديلات',
  'Signed, and names each person who may operate the account': 'موقّع، ويذكر اسم كل شخص قد يشغّل الحساب',
  'Shows every owner of 25% or more': 'يبيّن كل مالك يملك 25% أو أكثر',
  'Signed by an owner or director': 'موقّع من أحد المالكين أو المديرين',
  'No limit': 'بلا حد زمني',
  '1 months': 'شهر واحد',
  '2 months': 'شهران',
  '3 months': '3 أشهر',
  '6 months': '6 أشهر',
  '12 months': '12 شهراً',
  '18 months': '18 شهراً',
  '24 months': '24 شهراً',
  '3 months for a utility bill': '3 أشهر لفاتورة الخدمات',
  // why_not_valid_or_current in periodic_review
  'Issued too long ago': 'صدر منذ مدة طويلة',
  Expired: 'منتهي الصلاحية',
  'Expires within 30 days of the review': 'تنتهي صلاحيته خلال 30 يوماً من المراجعة',
  'A later version with amendments is on the company register': 'توجد نسخة أحدث مع تعديلات في السجل التجاري',
  'Needed for your business': 'مطلوب لنشاطك',
};

export function ruleText(text: string | null | undefined, lang: Lang): string {
  if (!text) return '';
  return lang === 'ar' ? (AR[text.trim()] ?? text) : text;
}
