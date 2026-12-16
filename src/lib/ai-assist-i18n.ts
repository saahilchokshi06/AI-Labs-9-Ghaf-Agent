export const AI_STRINGS = {
  en: { title: 'Ask the AI', label: 'Your request', placeholder: 'For example: Draft the request for CU-00436', send: 'Send', thinking: 'Working…', badge: 'AI draft',
    note: 'AI assistant. It drafts; a person decides. It never sends anything.', source: 'Source:', copy: 'Copy', copied: 'Copied', use: 'Use as customer message', used: 'Added to the message box',
    useHint: 'Pick an outcome that asks the customer first, then use the draft.',
    left: (used: number, cap: number) => `${used} of ${cap} AI answers used today, for all staff.`,
    capReached: (cap: number) => `The AI has reached its limit of ${cap} answers for today. It works again tomorrow. Please write this one yourself.`,
    off: 'The AI is turned off for all staff. A senior compliance officer can turn it on.', turnOff: 'Turn off for all staff', turnOn: 'Turn on for all staff', statusError: 'Could not check whether the AI is on. Please reload.' },
  ar: { title: 'اسأل الذكاء الاصطناعي', label: 'طلبك', placeholder: 'مثال: اكتب مسودة الطلب للعميل CU-00436', send: 'إرسال', thinking: 'جارٍ العمل…', badge: 'مسودة ذكاء اصطناعي',
    note: 'مساعد ذكاء اصطناعي. يكتب المسودة، والقرار لشخص. لا يرسل أي شيء.', source: 'المصدر:', copy: 'نسخ', copied: 'تم النسخ', use: 'استخدمها كرسالة للعميل', used: 'أُضيفت إلى خانة الرسالة',
    useHint: 'اختر أولاً نتيجة تطلب من العميل، ثم استخدم المسودة.',
    left: (used: number, cap: number) => `استُخدمت ${used} من ${cap} إجابة اليوم، لكل الموظفين.`,
    capReached: (cap: number) => `بلغ الذكاء الاصطناعي حدّه اليومي وهو ${cap} إجابة. سيعمل مجدداً غداً. يرجى كتابة هذه الرسالة بنفسك.`,
    off: 'الذكاء الاصطناعي متوقف لكل الموظفين. يمكن لكبير موظفي الامتثال تشغيله.', turnOff: 'إيقافه لكل الموظفين', turnOn: 'تشغيله لكل الموظفين', statusError: 'تعذّر التحقق من حالة الذكاء الاصطناعي. يرجى إعادة التحميل.' },
} as const;
