import { documentMessage, STRINGS, CHECK_STRINGS, type Lang } from "./i18n";
import type { CheckResult } from "./document-check";
import { isExceptionRequest } from "./review";
import { AUTH_STRINGS } from "./auth-i18n";

export type Intent = "what_to_send" | "status" | "person" | "free_text" | "document_result" | "extra_request";

export interface ReplyContext {
  lang: Lang;
  toSend: number;
  sent: number;
  held: number;
  result?: CheckResult;
  /** Signed-in customer's own ID and business name; anything else is another customer. */
  ownId?: string;
  ownBusiness?: string | null;
  /** Profile not finished: no counts, only the profile prompt (handovers still work). */
  profileLocked?: boolean;
  extraDocument?: { name: string; reason: string };
  /** Signed-out visitor on the public Home page: general fixed replies only. */
  audience?: "public";
}

/** Passport and Emirates ID numbers keep their last 4 characters only. Phone numbers stay: an officer may need to call. */
export function maskIdNumbers(text: string): string {
  return text
    .replace(/\b784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d\b/g, (m) => `••••${m.replace(/\D/g, "").slice(-4)}`)
    .replace(/\b[A-Z]{1,2}\d{6,8}\b/gi, (m) => `••••${m.slice(-4)}`);
}

/** Fixed replies for signed-out visitors (Doc07 s3). No review data is available here. */
function publicReply(intent: Intent, text: string, lang: Lang): string {
  const en = lang === "en";
  if (intent === "person" || isExceptionRequest(text) || /complain|شكو/i.test(text)) return STRINGS[lang].handoverReply;
  if (intent === "what_to_send" || /document|send|need|مستند|أرسل/i.test(text) && intent === "free_text") {
    return en
      ? "Every business sends TL, MOA, SHR, RES, ADR, IDO and IDS, and BNK if it holds a bank account. Outside the UAE: add CGS. Licensed financial firm: add LIC, AML and FIN. Investment fund: add FIN, FOD and FML. Higher-risk industry: add SOF. A person at Ghaf Bank decides on every document. Source: Doc07 s3."
      : "ترسل كل شركة TL وMOA وSHR وRES وADR وIDO وIDS، وBNK إذا كان لديها حساب مصرفي. خارج الإمارات: أضف CGS. شركة مالية مرخّصة: أضف LIC وAML وFIN. صندوق استثمار: أضف FIN وFOD وFML. قطاع عالي المخاطر: أضف SOF. يقرر شخص في بنك الغاف بشأن كل مستند. المصدر: Doc07 القسم 3.";
  }
  if (intent === "status" || /review|status|مراجع|حالة/i.test(text)) {
    return en ? "Please log in to see your review. I can't see any review on this page." : "يرجى تسجيل الدخول لرؤية مراجعتك. لا يمكنني رؤية أي مراجعة في هذه الصفحة.";
  }
  return en ? "That isn't in our files. You can ask for a person." : "هذا غير موجود في ملفاتنا. يمكنك طلب التحدث إلى شخص.";
}

/**
 * Customer numbers in a message, as five digits: "CU-00435", "cu 435", "customer 00435", "العميل ٤٣٥", or a bare "00435".
 * Part of a longer number (a phone, a passport) does not count.
 */
export function customerNumbers(text: string): string[] {
  const t = text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const found = [
    ...t.matchAll(/\bCU[\s\-–—_#:]*(\d{1,5})(?!\d)/gi),
    ...t.matchAll(/\b(?:customer|client|applicant)s?(?:\s+(?:number|no\.?|id|account))?[\s#:\-]*(\d{3,5})(?![\d\w])/gi),
    ...t.matchAll(/(?:عميل|زبون)(?:\s+رقم)?[\s#:\-]*(\d{3,5})(?!\d)/g),
    ...t.matchAll(/(?<![\w.,\-+/])(0\d{4})(?![\w\-/]|[.,]\d)/g),
  ];
  return [...new Set(found.map((m) => m[1]!.padStart(5, "0")))];
}

/** Rule: Nabat only discusses the signed-in customer. Another customer ID, or a company name that is not theirs, is declined. */
export function mentionsOtherCustomer(text: string, ownId: string | undefined, ownBusiness?: string | null): boolean {
  const own5 = (ownId ?? "").replace(/\D/g, "");
  if (customerNumbers(text).some((id) => id !== own5)) return true;
  const company = /\b(L\.?L\.?C|FZE|FZCO|FZ-LLC|Ltd|Inc|PJSC)\b|شركة|ذ\.م\.م/i;
  // "Limited" is a company only after a name: "Falcon Trading Limited", not "limited time".
  const limited = /\b[A-Z][\w&'-]+ (Limited|LIMITED)\b|\b(trading|company|group|holdings?|services|supplies|logistics|industries|enterprises|international) limited\b(?! (time|number|access|period))/;
  if (company.test(text) || limited.test(text)) {
    const own = (ownBusiness ?? "").toLowerCase().replace(/\s+(llc|l\.l\.c)$/, "");
    return !own || !text.toLowerCase().includes(own);
  }
  return false;
}

/**
 * Single entry point for every assistant reply.
 * Fixed answers for now; a language model will be connected here later.
 */
export function getReply(intent: Intent, text: string, ctx: ReplyContext): string {
  if (ctx.audience === "public") return publicReply(intent, text, ctx.lang);
  const left = Math.max(0,ctx.toSend - ctx.sent);
  const en = ctx.lang === "en";
  const handover = STRINGS[ctx.lang].handoverReply;
  if (intent === "free_text" && mentionsOtherCustomer(text, ctx.ownId, ctx.ownBusiness)) return AUTH_STRINGS[ctx.lang].ownOnly;
  if (intent === "person" || (intent === "free_text" && isExceptionRequest(text))) return handover;
  if (ctx.profileLocked) return STRINGS[ctx.lang].profileFirst;
  if (intent === "document_result") {
    if (!ctx.result || ctx.result.outcome === "person") return handover;
    return `${documentMessage(ctx.result, ctx.lang)} ${CHECK_STRINGS[ctx.lang].officer} ${STRINGS[ctx.lang].srcRules}`;
  }
  if (intent === "extra_request") return ctx.extraDocument ? (en ? `We need one more document from you: ${ctx.extraDocument.name}. ${ctx.extraDocument.reason}` : `نحتاج إلى مستند آخر منك: ${ctx.extraDocument.name}. ${ctx.extraDocument.reason}`) : "";
  switch (intent) {
    case "what_to_send":
      return en
        ? `You have ${left} document${left === 1 ? "" : "s"} left to send. They are listed under "Please send", each with the reason we need it.`
        : `بقي عليك إرسال ${left} من المستندات. تجدها في قائمة "يرجى إرسال" مع سبب طلب كل منها.`;
    case "status":
      return ctx.toSend === 0 ? STRINGS[ctx.lang].statusNothing : STRINGS[ctx.lang].statusReply(ctx.sent, ctx.toSend);
    case "free_text":
      return en
        ? "I can't answer that here. Try one of the options below, or ask for a person." // never repeats the customer's words: they can hold an ID number
        : "لا يمكنني الإجابة عن هذا هنا. جرّب أحد الخيارات أدناه، أو اطلب التحدث إلى شخص.";
  }
}
