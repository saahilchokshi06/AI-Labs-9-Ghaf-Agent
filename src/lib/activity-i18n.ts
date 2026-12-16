import type { Lang } from './i18n';
import type { ActivityAction } from './activity';

export const ACTIVITY_STRINGS: Record<Lang, {
  title: string; back: string; notAllowed: string; notAllowedBody: string; from: string; to: string; user: string; role: string; action: string; all: string;
  apply: string; clear: string; download: string; empty: string; shown: (n: number) => string; time: string; entered: string; showed: string; ticket: string; customer: string;
  actions: Record<ActivityAction, string>; roles: Record<string, string>;
}> = {
  en: {
    title: 'Activity log', back: 'Back to Staff desk', notAllowed: 'Not allowed', notAllowedBody: 'Only compliance officers and senior compliance officers can open the Activity log.',
    from: 'From', to: 'To', user: 'User', role: 'Role', action: 'Action', all: 'All', apply: 'Apply filters', clear: 'Clear', download: 'Download CSV',
    empty: 'No activity matches these filters.', shown: n => `${n} rows, newest first${n >= 500 ? ' (latest 500 shown; CSV has up to 5,000)' : ''}.`,
    time: 'Date and time', entered: 'Entered', showed: 'App showed', ticket: 'Ticket', customer: 'Customer',
    actions: { open_ticket: 'Opened a ticket', run_checks: 'Ran the document checks', ask_ai: 'Asked the AI', take: 'Take it', send_for_approval: 'Send for approval', ask_customer: 'Ask customer to send again', approve: 'Approve', return: 'Return', view_log_denied: 'Activity log: not allowed', download_csv: 'Downloaded CSV', assign: 'Assigned a ticket', add_document_type: 'Added a document type', undo_document_type: 'Undid a document type', create_user: 'Created a user ID', confirm_call: 'Confirmed a call', suggest_call_time: 'Suggested another call time', add_note: 'Added a staff note', draft_email: 'Saved an email draft', log_call: 'Logged a call', switch_ai: 'Turned the AI on or off' },
    roles: { service_officer: 'Service officer', compliance_officer: 'Compliance officer', senior_compliance_officer: 'Senior compliance officer' },
  },
  ar: {
    title: 'سجل النشاط', back: 'العودة إلى مكتب الموظفين', notAllowed: 'غير مسموح', notAllowedBody: 'يمكن لموظفي الامتثال وكبار موظفي الامتثال فقط فتح سجل النشاط.',
    from: 'من', to: 'إلى', user: 'المستخدم', role: 'الدور', action: 'الإجراء', all: 'الكل', apply: 'تطبيق', clear: 'مسح', download: 'تنزيل CSV',
    empty: 'لا يوجد نشاط يطابق هذه الفلاتر.', shown: n => `${n} صفاً، الأحدث أولاً${n >= 500 ? ' (يظهر آخر 500)' : ''}.`,
    time: 'التاريخ والوقت', entered: 'المُدخل', showed: 'ما عرضه التطبيق', ticket: 'التذكرة', customer: 'العميل',
    actions: { open_ticket: 'فتح تذكرة', run_checks: 'تشغيل فحوصات المستند', ask_ai: 'سؤال الذكاء الاصطناعي', take: 'استلام', send_for_approval: 'إرسال للموافقة', ask_customer: 'طلب الإرسال مجدداً', approve: 'موافقة', return: 'إرجاع', view_log_denied: 'سجل النشاط: غير مسموح', download_csv: 'تنزيل CSV', assign: 'إسناد تذكرة', add_document_type: 'إضافة نوع مستند', undo_document_type: 'التراجع عن نوع مستند', create_user: 'إنشاء رقم مستخدم', confirm_call: 'تأكيد مكالمة', suggest_call_time: 'اقتراح وقت آخر للمكالمة', add_note: 'إضافة ملاحظة داخلية', draft_email: 'حفظ مسودة بريد', log_call: 'تسجيل مكالمة', switch_ai: 'تشغيل الذكاء الاصطناعي أو إيقافه' },
    roles: { service_officer: 'موظف خدمة', compliance_officer: 'موظف امتثال', senior_compliance_officer: 'كبير موظفي الامتثال' },
  },
};
